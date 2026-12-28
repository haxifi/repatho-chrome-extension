<script lang="ts">
  import { onMount } from 'svelte';
  import type {
    RedirectCategory,
    RedirectGroup,
    RedirectSite,
  } from '@/src/domain/models/types';
  import { createEmptySite } from '@/src/domain/models/defaults';
  import { createExtensionState } from '@/src/stores/extensionState.svelte';
  import { createThemeState } from '@/src/stores/theme.svelte';
  import RepathoLogo from '@/src/components/RepathoLogo.svelte';
  import SidebarTree from '@/src/components/SidebarTree.svelte';
  import SiteEditor from '@/src/components/SiteEditor.svelte';
  import TestUrlPanel from '@/src/components/TestUrlPanel.svelte';
  import ConfirmDialog from '@/src/components/ConfirmDialog.svelte';
  import GroupCategoryModal from '@/src/components/GroupCategoryModal.svelte';
  import ImportExportModal from '@/src/components/ImportExportModal.svelte';
  import PermissionsModal from '@/src/components/PermissionsModal.svelte';

  const PAYPAL_DONATION_URL = 'https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86';
  const GITHUB_REPO_URL = 'https://github.com/haxifi/repatho-chrome-extension';

  const ext = createExtensionState();
  const theme = createThemeState();

  onMount(() => {
    const disconnectExt = ext.connect();
    const disconnectTheme = theme.connect();
    return () => {
      if (themeAnnouncementTimer !== null) {
        clearTimeout(themeAnnouncementTimer);
        themeAnnouncementTimer = null;
      }
      disconnectExt();
      disconnectTheme();
    };
  });

  let selectedTarget = $state<{
    groupId: string;
    categoryId: string;
    siteId: string;
    draftNewSite?: RedirectSite;
  } | null>(null);

  let savingSite = $state(false);
  let showImportExport = $state(false);
  let showPermissions = $state(false);

  let groupCatModal = $state<{
    open: boolean;
    mode: 'create-group' | 'edit-group' | 'create-category' | 'edit-category';
    groupId?: string;
    categoryId?: string;
    initialName?: string;
    initialDescription?: string;
  }>({
    open: false,
    mode: 'create-group',
  });

  let confirmDialog = $state<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => Promise<void>;
  }>({
    open: false,
    title: '',
    message: '',
    confirmLabel: 'Delete',
    onConfirm: async () => {},
  });

  const activeSelection = $derived.by(() => {
    if (!selectedTarget) return null;
    const group = ext.configuration.groups.find((g) => g.id === selectedTarget?.groupId);
    const category = group?.categories.find((c) => c.id === selectedTarget?.categoryId);
    if (!group || !category) return null;

    if (selectedTarget.draftNewSite) {
      return {
        group,
        category,
        site: selectedTarget.draftNewSite,
        isNew: true,
      };
    }

    const existingSite = category.sites.find((s) => s.id === selectedTarget?.siteId);
    if (!existingSite) return null;
    return {
      group,
      category,
      site: existingSite,
      isNew: false,
    };
  });

  const themeActionLabel = $derived(
    theme.isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
  );
  let themeAnnouncement = $state('');
  let themeAnnouncementTimer: ReturnType<typeof setTimeout> | null = null;

  async function handleThemeToggle() {
    await theme.toggleTheme();
    if (themeAnnouncementTimer !== null) {
      clearTimeout(themeAnnouncementTimer);
    }
    themeAnnouncement = theme.isDark ? 'Dark theme enabled.' : 'Light theme enabled.';
    themeAnnouncementTimer = setTimeout(() => {
      themeAnnouncement = '';
      themeAnnouncementTimer = null;
    }, 1500);
  }

  function openCreateGroup() {
    groupCatModal = {
      open: true,
      mode: 'create-group',
    };
  }

  function openEditGroup(group: RedirectGroup) {
    groupCatModal = {
      open: true,
      mode: 'edit-group',
      groupId: group.id,
      initialName: group.name,
      initialDescription: group.description ?? '',
    };
  }

  function openCreateCategory(groupId: string) {
    groupCatModal = {
      open: true,
      mode: 'create-category',
      groupId,
    };
  }

  function openEditCategory(payload: { groupId: string; category: RedirectCategory }) {
    groupCatModal = {
      open: true,
      mode: 'edit-category',
      groupId: payload.groupId,
      categoryId: payload.category.id,
      initialName: payload.category.name,
    };
  }

  async function handleGroupCategorySave(payload: { name: string; description?: string }) {
    const modal = groupCatModal;

    if (modal.mode === 'create-group') {
      await ext.createGroup(payload.name, payload.description);
    } else if (modal.mode === 'edit-group' && modal.groupId) {
      await ext.updateGroup(modal.groupId, {
        name: payload.name,
        ...(payload.description !== undefined ? { description: payload.description } : {}),
      });
    } else if (modal.mode === 'create-category' && modal.groupId) {
      await ext.createCategory(modal.groupId, payload.name);
    } else if (modal.mode === 'edit-category' && modal.groupId && modal.categoryId) {
      await ext.updateCategory(modal.groupId, modal.categoryId, { name: payload.name });
    }

    groupCatModal = { ...groupCatModal, open: false };
  }

  function promptDeleteGroup(group: RedirectGroup) {
    confirmDialog = {
      open: true,
      title: `Delete group "${group.name}"?`,
      message: `This will permanently delete "${group.name}" along with its ${group.categories.length} category(ies) and all contained sites.`,
      confirmLabel: 'Delete Group',
      onConfirm: async () => {
        confirmDialog = { ...confirmDialog, open: false };
        await ext.deleteGroup(group.id);
        if (!ext.errorMessage && selectedTarget?.groupId === group.id) {
          selectedTarget = null;
        }
      },
    };
  }

  function promptDeleteCategory(payload: { groupId: string; category: RedirectCategory }) {
    confirmDialog = {
      open: true,
      title: `Delete category "${payload.category.name}"?`,
      message: `This will permanently delete "${payload.category.name}" and its ${payload.category.sites.length} site rule(s).`,
      confirmLabel: 'Delete Category',
      onConfirm: async () => {
        confirmDialog = { ...confirmDialog, open: false };
        await ext.deleteCategory(payload.groupId, payload.category.id);
        if (!ext.errorMessage && selectedTarget?.categoryId === payload.category.id) {
          selectedTarget = null;
        }
      },
    };
  }

  function startCreateSite(payload: { groupId: string; categoryId: string }) {
    const draft = createEmptySite({ name: '' });
    selectedTarget = {
      groupId: payload.groupId,
      categoryId: payload.categoryId,
      siteId: draft.id,
      draftNewSite: draft,
    };
  }

  function handleSelectSite(payload: { groupId: string; categoryId: string; siteId: string }) {
    selectedTarget = { ...payload };
  }

  async function handleSaveSite(site: RedirectSite) {
    if (!selectedTarget) return;
    savingSite = true;
    try {
      const result = await ext.saveSiteWithPermission(
        selectedTarget.groupId,
        selectedTarget.categoryId,
        site,
      );
      if (result.saved) {
        selectedTarget = {
          groupId: selectedTarget.groupId,
          categoryId: selectedTarget.categoryId,
          siteId: result.site.id,
        };
      } else {
        selectedTarget = {
          ...selectedTarget,
          draftNewSite: selectedTarget.draftNewSite ? result.site : undefined,
        };
      }
    } finally {
      savingSite = false;
    }
  }

  function promptDeleteSite(site: RedirectSite) {
    if (!selectedTarget) return;
    const { groupId, categoryId } = selectedTarget;
    confirmDialog = {
      open: true,
      title: `Delete site "${site.name}"?`,
      message: `Remove redirect rule "${site.name}" (${site.sourceBaseUrl} → ${site.targetBaseUrl})?`,
      confirmLabel: 'Delete Site',
      onConfirm: async () => {
        confirmDialog = { ...confirmDialog, open: false };
        await ext.deleteSite(groupId, categoryId, site.id);
        if (!ext.errorMessage && selectedTarget?.siteId === site.id) {
          selectedTarget = null;
        }
      },
    };
  }

  function downloadCorruptedBackup() {
    if (!ext.corruptedBackup) return;
    const blob = new Blob([JSON.stringify(ext.corruptedBackup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'repatho-corrupted-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
</script>

<div class="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
  <!-- Top Header -->
  <header class="border-b border-[var(--border-subtle)] bg-[var(--bg-shell)] px-6 py-3">
    <div class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-3">
        <RepathoLogo size={34} className="shrink-0" />
        <div>
          <h1 class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            Repatho
          </h1>
          <p class="text-xs text-[var(--text-muted)]">
            Every URL, your destination.
          </p>
        </div>
      </div>

      <!-- Top-Right Toolbar: Status & Notices -> Import/Export -> Theme Switch -> GitHub -> PayPal -->
      <div class="flex flex-wrap items-center gap-2.5" data-testid="options-toolbar">
        <div class="inline-flex h-8 items-center gap-2 rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3 text-xs">
          <span
            class={`h-2 w-2 rounded-full ${
              ext.configuration.settings.enabled && (ext.diagnostics?.activeRuleCount ?? 0) > 0
                ? 'bg-[var(--status-success-solid)]'
                : ext.configuration.settings.enabled
                  ? 'bg-[var(--brand-primary)]'
                  : 'bg-[var(--text-subtle)]'
            }`}
          ></span>
          <span data-testid="options-active-rule-count" class="font-medium text-[var(--text-secondary)]">
            {ext.diagnostics?.activeRuleCount ?? 0} active rule(s)
          </span>
        </div>

        <label class="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]">
          <input
            type="checkbox"
            checked={ext.configuration.settings.showNotifications}
            class="repatho-checkbox"
            onchange={(e) =>
              void ext.setShowNotifications((e.currentTarget as HTMLInputElement).checked)
            }
          />
          <span>In-app Notices</span>
        </label>

        <button
          type="button"
          role="switch"
          aria-checked={ext.configuration.settings.enabled}
          aria-label="Global redirection"
          data-testid="global-enable-switch"
          class={`repatho-switch inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-semibold ${
            ext.configuration.settings.enabled
              ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)] hover:bg-[var(--status-success-hover-bg)]'
              : 'repatho-btn-secondary'
          }`}
          onclick={() => void ext.setGlobalEnabled(!ext.configuration.settings.enabled)}
        >
          <span
            aria-hidden="true"
            class={`h-1.5 w-1.5 rounded-full ${
              ext.configuration.settings.enabled
                ? 'bg-[var(--status-success-solid)]'
                : 'bg-[var(--text-subtle)]'
            }`}
          ></span>
          <span>{ext.configuration.settings.enabled ? 'Redirects Enabled' : 'Redirects Paused'}</span>
        </button>

        <button
          type="button"
          data-testid="open-permissions-btn"
          class="repatho-btn-secondary inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium"
          onclick={() => {
            showPermissions = true;
          }}
        >
          Permissions ({ext.grantedOrigins.length})
        </button>

        <span class="hidden h-5 w-px bg-[var(--border-default)] sm:inline-block" aria-hidden="true"></span>

        <button
          type="button"
          data-testid="open-import-export-btn"
          class="repatho-btn-secondary inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium"
          onclick={() => {
            showImportExport = true;
          }}
        >
          Import / Export
        </button>

        <button
          type="button"
          data-testid="theme-toggle-btn"
          aria-label={themeActionLabel}
          data-tooltip={themeActionLabel}
          class="repatho-btn-secondary repatho-tooltip inline-flex h-8 w-8 items-center justify-center rounded-lg"
          onclick={() => void handleThemeToggle()}
        >
          {#if theme.isDark}
            <!-- Sun icon represents switching to Light Mode -->
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="text-[var(--theme-icon-color)]"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4.5"></circle>
              <line x1="12" y1="2" x2="12" y2="4.5"></line>
              <line x1="12" y1="19.5" x2="12" y2="22"></line>
              <line x1="4.93" y1="4.93" x2="6.7" y2="6.7"></line>
              <line x1="17.3" y1="17.3" x2="19.07" y2="19.07"></line>
              <line x1="2" y1="12" x2="4.5" y2="12"></line>
              <line x1="19.5" y1="12" x2="22" y2="12"></line>
              <line x1="4.93" y1="19.07" x2="6.7" y2="17.3"></line>
              <line x1="17.3" y1="6.7" x2="19.07" y2="4.93"></line>
            </svg>
          {:else}
            <!-- Moon icon represents switching to Dark Mode -->
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="text-[var(--theme-icon-color)]"
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
            </svg>
          {/if}
        </button>

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="github-repo-btn"
          aria-label="View Repatho on GitHub"
          data-tooltip="View on GitHub"
          class="repatho-btn-secondary repatho-tooltip inline-flex h-8 w-8 items-center justify-center rounded-lg"
        >
          <!-- Official GitHub Mark -->
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path
              d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"
            />
          </svg>
        </a>

        <a
          href={PAYPAL_DONATION_URL}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="paypal-donate-btn"
          aria-label="Donate — Support Repatho"
          data-tooltip="Support Repatho"
          class="repatho-btn-paypal repatho-tooltip repatho-tooltip-end inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              class="paypal-mark-dark"
              d="M7.076 21.337H2.47a.641.641 0 0 1-.633-.74L4.944.901C5.026.382 5.474 0 5.998 0h7.46c2.57 0 4.578.543 5.69 1.81 1.01 1.15 1.304 2.42 1.012 4.287-.023.143-.047.288-.077.437-.983 5.05-4.349 6.797-8.647 6.797h-2.19c-.524 0-.968.382-1.05.9l-1.12 7.106z"
            />
            <path
              class="paypal-mark-light"
              d="M21.222 6.917a3.35 3.35 0 0 0-.607-.541c-.013.076-.026.175-.041.254-.93 4.778-4.005 7.201-9.138 7.201h-2.19a.563.563 0 0 0-.556.479l-1.187 7.527h-.506l-.24 1.516a.56.56 0 0 0 .554.647h3.882c.46 0 .85-.334.922-.788.06-.26.76-4.852.816-5.09a.932.932 0 0 1 .923-.788h.58c3.76 0 6.705-1.528 7.565-5.946.36-1.847.174-3.388-.777-4.471z"
            />
          </svg>
          <span>Donate</span>
        </a>
      </div>
    </div>
  </header>

  <!-- Notices -->
  <div class="space-y-2 px-6 pt-4 empty:hidden" aria-live="polite">
    {#if themeAnnouncement}
      <span class="sr-only" role="status">{themeAnnouncement}</span>
    {/if}

    {#if ext.corruptedBackup}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-3 text-xs text-[var(--status-warning-text)]">
        <div class="min-w-0">
          <span class="font-semibold">Recovered corrupted configuration backup:</span>
          Saved snapshot from {ext.corruptedBackup.savedAt} so your data was not lost.
        </div>
        <div class="flex shrink-0 gap-2">
          <button
            type="button"
            class="repatho-btn-secondary rounded px-2.5 py-1 text-xs font-medium"
            onclick={downloadCorruptedBackup}
          >
            Download Backup
          </button>
          <button
            type="button"
            class="cursor-pointer rounded px-2.5 py-1 font-medium text-[var(--status-warning-text)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            onclick={() => void ext.dismissCorruptedBackup()}
          >
            Dismiss
          </button>
        </div>
      </div>
    {/if}

    {#if ext.errorMessage}
      <div
        role="alert"
        class="flex items-center justify-between rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-4 py-3 text-xs text-[var(--status-danger-text)]"
      >
        <span class="min-w-0 break-words">{ext.errorMessage}</span>
        <button
          type="button"
          aria-label="Dismiss error"
          class="ml-4 shrink-0 cursor-pointer rounded px-1 font-semibold opacity-75 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          onclick={ext.clearError}
        >
          ×
        </button>
      </div>
    {/if}

    {#if ext.statusNotice}
      <div
        role="status"
        data-testid="status-notice"
        class={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-xs ${
          ext.statusNotice.kind === 'success'
            ? 'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
            : ext.statusNotice.kind === 'warning'
              ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]'
              : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
        }`}
      >
        <span class="min-w-0 break-words">{ext.statusNotice.text}</span>
        <button
          type="button"
          aria-label="Dismiss notice"
          class="ml-4 shrink-0 cursor-pointer rounded px-1 font-semibold opacity-75 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          onclick={ext.clearNotice}
        >
          ×
        </button>
      </div>
    {/if}
  </div>

  <!-- Main Split Layout -->
  {#if ext.loading}
    <div class="flex flex-1 items-center justify-center p-12 text-sm text-[var(--text-muted)]">
      Loading configuration...
    </div>
  {:else}
    <div class="flex flex-1 flex-col lg:flex-row">
      <SidebarTree
        configuration={ext.configuration}
        selectedSiteId={activeSelection?.site.id ?? null}
        hasPermission={ext.hasPermissionForSite}
        conflictsBySiteId={ext.conflictsBySiteId}
        onselectsite={handleSelectSite}
        oncreategroup={openCreateGroup}
        oneditgroup={openEditGroup}
        ondeletegroup={promptDeleteGroup}
        ontogglegroup={(p) => void ext.updateGroup(p.groupId, { enabled: p.enabled })}
        oncreatecategory={openCreateCategory}
        oneditcategory={openEditCategory}
        ondeletecategory={promptDeleteCategory}
        ontogglecategory={(p) =>
          void ext.updateCategory(p.groupId, p.categoryId, { enabled: p.enabled })
        }
        oncreatesite={startCreateSite}
        ontogglesite={(p) =>
          void ext.toggleSiteEnabled(p.groupId, p.categoryId, p.site, p.enabled)
        }
      />

      <main class="min-w-0 flex-1 space-y-6 p-6">
        {#if activeSelection}
          {#key activeSelection.site.id}
            <SiteEditor
              configuration={ext.configuration}
              group={activeSelection.group}
              category={activeSelection.category}
              site={activeSelection.site}
              isNew={activeSelection.isNew}
              hasPermission={ext.hasPermissionForSite(activeSelection.site.sourceBaseUrl)}
              conflicts={ext.conflictsBySiteId.get(activeSelection.site.id) ?? []}
              saving={savingSite || ext.syncing}
              onsave={(site) => void handleSaveSite(site)}
              ondelete={promptDeleteSite}
              onrequestpermission={(site) => void ext.requestSitePermission(site)}
              oncancel={() => {
                if (activeSelection?.isNew) {
                  selectedTarget = null;
                }
              }}
            />
          {/key}
        {:else}
          <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-8 shadow-[var(--shadow-card)]">
            <h2 class="text-lg font-semibold text-[var(--text-primary)]">
              Configure Redirect Rules
            </h2>
            <p class="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--text-secondary)]">
              Organize remote-to-local URL redirects in a Group → Category → Site hierarchy. Select a site in the sidebar to edit its origin mapping and query rules, or create a new Group to get started.
            </p>
            <div class="mt-6 grid gap-4 sm:grid-cols-3">
              <div class="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
                <div class="text-xs font-medium text-[var(--text-muted)]">Groups</div>
                <div class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {ext.configuration.groups.length}
                </div>
              </div>
              <div class="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
                <div class="text-xs font-medium text-[var(--text-muted)]">Configured Sites</div>
                <div class="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {ext.effectiveSites.length}
                </div>
              </div>
              <div class="rounded-lg border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
                <div class="text-xs font-medium text-[var(--text-muted)]">Active Chrome Rules</div>
                <div class="mt-1 text-2xl font-bold text-[var(--brand-text)]">
                  {ext.diagnostics?.activeRuleCount ?? 0}
                </div>
              </div>
            </div>
          </div>
        {/if}

        <TestUrlPanel simulate={ext.simulateUrl} />
      </main>
    </div>
  {/if}

  <GroupCategoryModal
    open={groupCatModal.open}
    mode={groupCatModal.mode}
    initialName={groupCatModal.initialName}
    initialDescription={groupCatModal.initialDescription}
    onsave={(payload) => void handleGroupCategorySave(payload)}
    oncancel={() => {
      groupCatModal = { ...groupCatModal, open: false };
    }}
  />

  <ConfirmDialog
    open={confirmDialog.open}
    title={confirmDialog.title}
    message={confirmDialog.message}
    confirmLabel={confirmDialog.confirmLabel}
    onconfirm={() => void confirmDialog.onConfirm()}
    oncancel={() => {
      confirmDialog = { ...confirmDialog, open: false };
    }}
  />

  <ImportExportModal
    open={showImportExport}
    exportJson={ext.exportConfigurationJson}
    validateImport={ext.validateImportJson}
    onimport={(cfg) => {
      showImportExport = false;
      void ext.applyImport(cfg);
    }}
    onclose={() => {
      showImportExport = false;
    }}
  />

  <PermissionsModal
    open={showPermissions}
    grantedOrigins={ext.grantedOrigins}
    sites={ext.effectiveSites}
    onrevoke={ext.revokeOriginPermission}
    onclose={() => {
      showPermissions = false;
    }}
  />
</div>
