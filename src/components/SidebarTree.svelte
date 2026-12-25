<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import type {
    RedirectCategory,
    RedirectConfiguration,
    RedirectGroup,
    RedirectSite,
  } from '../domain/models/types';
  import type { ConflictInfo } from '../domain/interfaces';
  import {
    getSiteDisabledReason,
    isCategoryEffectivelyEnabled,
    isSiteEffectivelyEnabled,
  } from '../domain/Hierarchy';

  interface Props {
    configuration: RedirectConfiguration;
    selectedSiteId: string | null;
    hasPermission: (sourceBaseUrl: string) => boolean;
    conflictsBySiteId: Map<string, ConflictInfo[]>;
    onselectsite: (payload: { groupId: string; categoryId: string; siteId: string }) => void;
    oncreategroup: () => void;
    oneditgroup: (group: RedirectGroup) => void;
    ondeletegroup: (group: RedirectGroup) => void;
    ontogglegroup: (payload: { groupId: string; enabled: boolean }) => void;
    oncreatecategory: (groupId: string) => void;
    oneditcategory: (payload: { groupId: string; category: RedirectCategory }) => void;
    ondeletecategory: (payload: { groupId: string; category: RedirectCategory }) => void;
    ontogglecategory: (payload: { groupId: string; categoryId: string; enabled: boolean }) => void;
    oncreatesite: (payload: { groupId: string; categoryId: string }) => void;
    ontogglesite: (payload: {
      groupId: string;
      categoryId: string;
      site: RedirectSite;
      enabled: boolean;
    }) => void;
  }

  let {
    configuration,
    selectedSiteId,
    hasPermission,
    conflictsBySiteId,
    onselectsite,
    oncreategroup,
    oneditgroup,
    ondeletegroup,
    ontogglegroup,
    oncreatecategory,
    oneditcategory,
    ondeletecategory,
    ontogglecategory,
    oncreatesite,
    ontogglesite,
  }: Props = $props();

  let searchQuery = $state('');
  const collapsedGroups = new SvelteSet<string>();
  const collapsedCategories = new SvelteSet<string>();

  function toggleGroupExpanded(groupId: string) {
    if (collapsedGroups.has(groupId)) collapsedGroups.delete(groupId);
    else collapsedGroups.add(groupId);
  }

  function toggleCategoryExpanded(categoryId: string) {
    if (collapsedCategories.has(categoryId)) collapsedCategories.delete(categoryId);
    else collapsedCategories.add(categoryId);
  }

  const hasActiveSearch = $derived(searchQuery.trim().length > 0);

  const sortedGroups = $derived.by(() => {
    const q = searchQuery.trim().toLowerCase();
    const groups = [...configuration.groups].sort((a, b) => a.sortOrder - b.sortOrder);
    if (!q) return groups;

    return groups
      .map((group) => {
        const groupMatch =
          group.name.toLowerCase().includes(q) ||
          (group.description?.toLowerCase().includes(q) ?? false);
        const filteredCategories = group.categories
          .map((cat) => {
            const catMatch = cat.name.toLowerCase().includes(q);
            const filteredSites = cat.sites.filter(
              (site) =>
                groupMatch ||
                catMatch ||
                site.name.toLowerCase().includes(q) ||
                site.sourceBaseUrl.toLowerCase().includes(q) ||
                site.targetBaseUrl.toLowerCase().includes(q) ||
                (site.matchPathPrefix?.toLowerCase().includes(q) ?? false),
            );
            if (groupMatch || catMatch || filteredSites.length > 0) {
              return { ...cat, sites: filteredSites };
            }
            return null;
          })
          .filter((c): c is RedirectCategory => c !== null);

        if (groupMatch || filteredCategories.length > 0) {
          return { ...group, categories: filteredCategories };
        }
        return null;
      })
      .filter((g): g is RedirectGroup => g !== null);
  });

  function siteStatusBadge(
    group: RedirectGroup,
    category: RedirectCategory,
    site: RedirectSite,
  ): { label: string; tone: string } {
    const reason = getSiteDisabledReason(configuration, group, category, site);
    if (reason === 'extension') {
      return {
        label: 'Global Off',
        tone: 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-text)]',
      };
    }
    if (reason === 'group') {
      return {
        label: 'Group Off',
        tone: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
      };
    }
    if (reason === 'category') {
      return {
        label: 'Category Off',
        tone: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
      };
    }
    if (reason === 'site') {
      return {
        label: 'Disabled',
        tone: 'bg-[var(--status-neutral-bg)] text-[var(--status-neutral-text)]',
      };
    }

    const conflicts = conflictsBySiteId.get(site.id) ?? [];
    if (conflicts.some((c) => c.code !== 'CHAIN_WARNING')) {
      return {
        label: 'Blocked',
        tone: 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]',
      };
    }

    if (!hasPermission(site.sourceBaseUrl)) {
      return {
        label: 'No Permission',
        tone: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]',
      };
    }

    return {
      label: 'Active',
      tone: 'bg-[var(--status-success-bg)] text-[var(--status-success-text)]',
    };
  }
</script>

<!-- Increased desktop width from 352px (lg:w-88) to 420px (+19.3%) for breathing room -->
<aside
  aria-label="Redirect hierarchy navigation"
  data-testid="rule-hierarchy-sidebar"
  class="flex w-full flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-shell)] lg:w-[420px] lg:shrink-0 lg:self-stretch lg:border-b-0 lg:border-r"
>
  <div class="border-b border-[var(--border-subtle)] p-4">
    <div class="flex items-center justify-between gap-2">
      <h2 class="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        Rule Hierarchy
      </h2>
      <button
        type="button"
        data-testid="new-group-btn"
        class="repatho-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium"
        onclick={oncreategroup}
      >
        + New Group
      </button>
    </div>
    <div class="relative mt-3">
      <label for="hierarchy-search" class="sr-only">Filter groups, categories, or sites</label>
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--text-subtle)]"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8"></circle>
        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
      </svg>
      <input
        id="hierarchy-search"
        bind:value={searchQuery}
        type="search"
        placeholder="Filter groups, categories, URLs..."
        class="repatho-input w-full rounded-lg py-1.5 pr-3 pl-8 text-xs"
      />
    </div>
  </div>

  <div class="flex-1 overflow-y-auto p-3.5">
    {#if sortedGroups.length === 0}
      <div class="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 text-center">
        <p class="text-sm font-medium text-[var(--text-primary)]">
          {searchQuery ? 'No matching rules found' : 'No groups configured yet'}
        </p>
        <p class="mt-1 text-xs text-[var(--text-muted)]">
          {searchQuery
            ? 'Try clearing your filter.'
            : 'Create a Group (e.g., Workspace) to organize Categories and Sites.'}
        </p>
        {#if !searchQuery}
          <button
            type="button"
            class="repatho-btn-primary mt-3 rounded-lg px-3.5 py-1.5 text-xs font-medium"
            onclick={oncreategroup}
          >
            Create First Group
          </button>
        {/if}
      </div>
    {:else}
      <ul class="space-y-2.5">
        {#each sortedGroups as group (group.id)}
          {@const groupCollapsed = !hasActiveSearch && collapsedGroups.has(group.id)}
          <li class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)]">
            <!-- Group Header -->
            <div class="flex items-center justify-between gap-2.5 px-3 py-2.5">
              <div class="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  aria-expanded={!groupCollapsed}
                  aria-label={`${groupCollapsed ? 'Expand' : 'Collapse'} group ${group.name}`}
                  onclick={() => toggleGroupExpanded(group.id)}
                >
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    class={`transition-transform duration-150 ${groupCollapsed ? '' : 'rotate-90'}`}
                    aria-hidden="true"
                  >
                    <polyline points="9 18 15 12 9 6"></polyline>
                  </svg>
                </button>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span
                      title={group.name}
                      class={`truncate text-sm font-semibold ${
                        group.enabled && configuration.settings.enabled
                          ? 'text-[var(--text-primary)]'
                          : 'text-[var(--text-subtle)]'
                      }`}
                    >
                      {group.name}
                    </span>
                  </div>
                  {#if group.description}
                    <p title={group.description} class="truncate text-[11px] text-[var(--text-muted)]">
                      {group.description}
                    </p>
                  {/if}
                </div>
              </div>

              <div class="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={group.enabled}
                  aria-label={`Toggle group ${group.name}`}
                  data-testid={`toggle-group-${group.id}`}
                  class={`repatho-switch relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                    group.enabled ? 'bg-[var(--brand-primary)]' : 'bg-[var(--switch-off-bg)]'
                  }`}
                  onclick={() => ontogglegroup({ groupId: group.id, enabled: !group.enabled })}
                >
                  <span
                    class={`inline-block h-3.5 w-3.5 transform rounded-full bg-[var(--switch-knob)] shadow-xs transition-transform ${
                      group.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  ></span>
                </button>
                <button
                  type="button"
                  title="Add Category"
                  aria-label={`Add category to ${group.name}`}
                  data-testid={`add-category-${group.id}`}
                  class="min-h-6 cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-[var(--brand-text)] hover:bg-[var(--brand-subtle-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  onclick={() => oncreatecategory(group.id)}
                >
                  +Cat
                </button>
                <button
                  type="button"
                  title="Edit Group"
                  aria-label={`Edit group ${group.name}`}
                  class="min-h-6 cursor-pointer rounded-md px-1.5 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  onclick={() => oneditgroup(group)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  title="Delete Group"
                  aria-label={`Delete group ${group.name}`}
                  class="min-h-6 cursor-pointer rounded-md px-1.5 py-1 text-xs text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  onclick={() => ondeletegroup(group)}
                >
                  Del
                </button>
              </div>
            </div>

            <!-- Categories -->
            {#if !groupCollapsed}
              {@const sortedCats = [...group.categories].sort((a, b) => a.sortOrder - b.sortOrder)}
              <div class="border-t border-[var(--border-subtle)] px-2.5 pt-2 pb-2.5">
                {#if sortedCats.length === 0}
                  <p class="px-2 py-2 text-xs text-[var(--text-muted)]">
                    No categories. Click <span class="font-medium text-[var(--brand-text)]">+Cat</span> to add one.
                  </p>
                {:else}
                  <ul class="space-y-2">
                    {#each sortedCats as category (category.id)}
                      {@const catCollapsed = !hasActiveSearch && collapsedCategories.has(category.id)}
                      {@const catEffective = isCategoryEffectivelyEnabled(
                        configuration,
                        group,
                        category,
                      )}
                      {@const sortedSites = [...category.sites].sort(
                        (a, b) => a.sortOrder - b.sortOrder,
                      )}
                      <li class="rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)]">
                        <div class="flex items-center justify-between gap-2 px-2.5 py-2">
                          <div class="flex min-w-0 flex-1 items-center gap-1.5">
                            <button
                              type="button"
                              class="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                              aria-expanded={!catCollapsed}
                              aria-label={`${catCollapsed ? 'Expand' : 'Collapse'} category ${category.name}`}
                              onclick={() => toggleCategoryExpanded(category.id)}
                            >
                              <svg
                                width="11"
                                height="11"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2.5"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                class={`transition-transform duration-150 ${catCollapsed ? '' : 'rotate-90'}`}
                                aria-hidden="true"
                              >
                                <polyline points="9 18 15 12 9 6"></polyline>
                              </svg>
                            </button>
                            <span
                              title={category.name}
                              class={`truncate text-xs font-semibold ${
                                catEffective ? 'text-[var(--text-primary)]' : 'text-[var(--text-subtle)]'
                              }`}
                            >
                              {category.name}
                            </span>
                            {#if category.enabled && (!group.enabled || !configuration.settings.enabled)}
                              <span class="shrink-0 rounded bg-[var(--status-warning-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--status-warning-text)]">
                                Inherited Off
                              </span>
                            {/if}
                          </div>

                          <div class="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={category.enabled}
                              aria-label={`Toggle category ${category.name}`}
                              data-testid={`toggle-category-${category.id}`}
                              class={`repatho-switch relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                category.enabled
                                  ? group.enabled && configuration.settings.enabled
                                    ? 'bg-[var(--brand-primary)]'
                                    : 'bg-[var(--brand-muted-fill)]'
                                  : 'bg-[var(--switch-off-bg)]'
                              }`}
                              onclick={() =>
                                ontogglecategory({
                                  groupId: group.id,
                                  categoryId: category.id,
                                  enabled: !category.enabled,
                                })
                              }
                            >
                              <span
                                class={`inline-block h-3 w-3 transform rounded-full bg-[var(--switch-knob)] shadow-xs transition-transform ${
                                  category.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                                }`}
                              ></span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Add site to ${category.name}`}
                              data-testid={`add-site-${category.id}`}
                              class="min-h-6 cursor-pointer rounded-md px-1.5 py-1 text-[11px] font-medium text-[var(--brand-text)] hover:bg-[var(--brand-subtle-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                              onclick={() =>
                                oncreatesite({ groupId: group.id, categoryId: category.id })
                              }
                            >
                              +Site
                            </button>
                            <button
                              type="button"
                              aria-label={`Edit category ${category.name}`}
                              class="min-h-6 cursor-pointer rounded-md px-1.5 py-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                              onclick={() => oneditcategory({ groupId: group.id, category })}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete category ${category.name}`}
                              class="min-h-6 cursor-pointer rounded-md px-1.5 py-1 text-[11px] text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                              onclick={() => ondeletecategory({ groupId: group.id, category })}
                            >
                              Del
                            </button>
                          </div>
                        </div>

                        <!-- Sites -->
                        {#if !catCollapsed}
                          <div class="border-t border-[var(--border-subtle)] p-1.5">
                            {#if sortedSites.length === 0}
                              <p class="px-2 py-1.5 text-[11px] text-[var(--text-muted)]">
                                No sites yet.
                              </p>
                            {:else}
                              <ul class="space-y-1">
                                {#each sortedSites as site (site.id)}
                                  {@const badge = siteStatusBadge(group, category, site)}
                                  {@const siteEffective = isSiteEffectivelyEnabled(
                                    configuration,
                                    group,
                                    category,
                                    site,
                                  )}
                                  <li>
                                    <div
                                      class={`flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
                                        selectedSiteId === site.id
                                          ? 'bg-[var(--brand-selected-bg)] ring-1 ring-[var(--brand-selected-ring)]'
                                          : 'hover:bg-[var(--bg-hover)]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        class="min-w-0 flex-1 cursor-pointer rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                                        data-testid={`select-site-${site.id}`}
                                        onclick={() =>
                                          onselectsite({
                                            groupId: group.id,
                                            categoryId: category.id,
                                            siteId: site.id,
                                          })
                                        }
                                      >
                                        <div class="flex items-center gap-1.5">
                                          <span
                                            title={site.name}
                                            class={`truncate text-xs font-medium ${
                                              siteEffective
                                                ? 'text-[var(--text-primary)]'
                                                : 'text-[var(--text-subtle)]'
                                            }`}
                                          >
                                            {site.name}
                                          </span>
                                          <span
                                            class={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${badge.tone}`}
                                          >
                                            {badge.label}
                                          </span>
                                        </div>
                                        <p
                                          title={`${site.sourceBaseUrl} → ${site.targetBaseUrl}`}
                                          class="mt-0.5 truncate font-mono text-[10.5px] text-[var(--text-muted)]"
                                        >
                                          {site.sourceBaseUrl} → {site.targetBaseUrl}
                                        </p>
                                      </button>

                                      <button
                                        type="button"
                                        role="switch"
                                        aria-checked={site.enabled}
                                        aria-label={`Toggle site ${site.name}`}
                                        data-testid={`toggle-site-${site.id}`}
                                        class={`repatho-switch relative inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
                                          site.enabled
                                            ? catEffective
                                              ? 'bg-[var(--status-success-solid)]'
                                              : 'bg-[var(--status-success-muted)]'
                                            : 'bg-[var(--switch-off-bg)]'
                                        }`}
                                        onclick={() =>
                                          ontogglesite({
                                            groupId: group.id,
                                            categoryId: category.id,
                                            site,
                                            enabled: !site.enabled,
                                          })
                                        }
                                      >
                                        <span
                                          class={`inline-block h-3 w-3 transform rounded-full bg-[var(--switch-knob)] shadow-xs transition-transform ${
                                            site.enabled ? 'translate-x-3.5' : 'translate-x-0.5'
                                          }`}
                                        ></span>
                                      </button>
                                    </div>
                                  </li>
                                {/each}
                              </ul>
                            {/if}
                          </div>
                        {/if}
                      </li>
                    {/each}
                  </ul>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</aside>
