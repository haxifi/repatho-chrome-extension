<script lang="ts">
  import { onMount } from 'svelte';
  import { createExtensionState } from '@/src/stores/extensionState.svelte';
  import { createThemeState } from '@/src/stores/theme.svelte';
  import RepathoLogo from '@/src/components/RepathoLogo.svelte';

  const ext = createExtensionState();
  const theme = createThemeState();

  onMount(() => {
    const disconnectExt = ext.connect();
    const disconnectTheme = theme.connect();
    return () => {
      disconnectExt();
      disconnectTheme();
    };
  });

  const blockingConflicts = $derived(
    (ext.diagnostics?.conflicts ?? []).filter((c) => c.code !== 'CHAIN_WARNING'),
  );

  let openOptionsError = $state<string | null>(null);

  async function openOptions() {
    openOptionsError = null;
    try {
      await chrome.runtime.openOptionsPage();
    } catch (err) {
      openOptionsError =
        err instanceof Error ? err.message : 'Unable to open the Options page.';
    }
  }
</script>

<main class="w-[348px] max-w-full bg-[var(--bg-canvas)] text-[var(--text-primary)]">
  <!-- Header -->
  <header class="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-shell)] px-4 py-3">
    <div class="flex min-w-0 items-center gap-2.5">
      <RepathoLogo size={28} className="shrink-0" />
      <div class="min-w-0">
        <h1 class="truncate text-sm font-semibold leading-tight tracking-tight text-[var(--text-primary)]">
          Repatho
        </h1>
        <p class="truncate text-[11px] text-[var(--text-muted)]">Every URL, your destination.</p>
      </div>
    </div>

    <span
      data-testid="popup-status-badge"
      class={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        ext.configuration.settings.enabled
          ? 'bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
          : 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-text)]'
      }`}
    >
      {ext.configuration.settings.enabled ? 'Active' : 'Paused'}
    </span>
  </header>

  {#if ext.loading}
    <div class="p-6 text-center text-xs text-[var(--text-muted)]">
      Loading status...
    </div>
  {:else}
    <div class="space-y-3.5 p-4">
      <!-- Quick Global Toggle -->
      <div class="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
        <div class="min-w-0">
          <div class="text-xs font-semibold text-[var(--text-primary)]">Global Redirection</div>
          <div class="text-[11px] text-[var(--text-muted)]">
            {ext.configuration.settings.enabled
              ? 'Active rules intercept main-frame navigations'
              : 'All rules are temporarily suspended'}
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={ext.configuration.settings.enabled}
          aria-label="Toggle global redirection"
          data-testid="popup-global-toggle"
          disabled={ext.syncing}
          class={`repatho-switch relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:opacity-50 ${
            ext.configuration.settings.enabled
              ? 'bg-[var(--brand-primary)]'
              : 'bg-[var(--switch-off-bg)]'
          }`}
          onclick={() => void ext.setGlobalEnabled(!ext.configuration.settings.enabled)}
        >
          <span
            class={`inline-block h-4 w-4 transform rounded-full bg-[var(--switch-knob)] shadow-xs transition-transform ${
              ext.configuration.settings.enabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          ></span>
        </button>
      </div>

      <!-- Rule Metrics -->
      <div class="grid grid-cols-2 gap-2.5">
        <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)]">
          <div class="text-[11px] font-medium text-[var(--text-muted)]">Active Rules</div>
          <div
            data-testid="popup-active-rule-count"
            class="mt-0.5 text-xl font-bold text-[var(--brand-text)]"
          >
            {ext.diagnostics?.activeRuleCount ?? 0}
          </div>
        </div>
        <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-card)]">
          <div class="text-[11px] font-medium text-[var(--text-muted)]">Enabled Sites</div>
          <div class="mt-0.5 text-xl font-bold text-[var(--text-primary)]">
            {ext.diagnostics?.effectivelyEnabledSiteCount ?? 0}
            <span class="text-xs font-normal text-[var(--text-muted)]">
              / {ext.diagnostics?.totalSites ?? 0}
            </span>
          </div>
        </div>
      </div>

      <!-- Diagnostics -->
      <section aria-label="Diagnostics" aria-live="polite" class="space-y-2 empty:hidden">
        {#if ext.errorMessage}
          <div
            role="alert"
            class="break-words rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger-text)]"
          >
            {ext.errorMessage}
          </div>
        {/if}

        {#if ext.diagnostics && ext.diagnostics.skippedNoPermissionSiteIds.length > 0}
          <div class="break-words rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs text-[var(--status-warning-text)]">
            {ext.diagnostics.skippedNoPermissionSiteIds.length} enabled site(s) require host permission in Options.
          </div>
        {/if}

        {#if blockingConflicts.length > 0}
          <div class="break-words rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger-text)]">
            {blockingConflicts.length} rule conflict(s) blocked to prevent loops.
          </div>
        {/if}

        {#if ext.diagnostics && ext.diagnostics.errors.length > 0}
          {#each ext.diagnostics.errors as err, i (`${i}-${err}`)}
            <div
              role="alert"
              class="break-words rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger-text)]"
            >
              {err}
            </div>
          {/each}
        {/if}

        {#if ext.diagnostics?.recoveredFromCorruptedStorage}
          <div class="break-words rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-2 text-xs text-[var(--status-warning-text)]">
            Corrupted storage detected; a backup was preserved in Options.
          </div>
        {/if}
      </section>

      <!-- Options Shortcut -->
      {#if openOptionsError}
        <div
          role="alert"
          class="break-words rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] px-3 py-2 text-xs text-[var(--status-danger-text)]"
        >
          {openOptionsError}
        </div>
      {/if}
      <button
        type="button"
        data-testid="open-options-btn"
        class="repatho-btn-primary w-full rounded-lg px-4 py-2.5 text-xs font-semibold"
        onclick={() => void openOptions()}
      >
        Open Configuration &amp; Rules
      </button>
    </div>
  {/if}
</main>
