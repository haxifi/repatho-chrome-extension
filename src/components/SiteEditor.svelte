<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type {
    QueryParameterMapping,
    RedirectCategory,
    RedirectConfiguration,
    RedirectGroup,
    RedirectSite,
  } from '../domain/models/types';
  import { createQueryMapping } from '../domain/models/defaults';
  import type { ConflictInfo } from '../domain/interfaces';
  import { validateSite } from '../domain/UrlValidator';
  import { getSiteDisabledReason } from '../domain/Hierarchy';

  interface Props {
    configuration: RedirectConfiguration;
    group: RedirectGroup;
    category: RedirectCategory;
    site: RedirectSite;
    isNew: boolean;
    hasPermission: boolean;
    conflicts: ConflictInfo[];
    saving: boolean;
    onsave: (site: RedirectSite) => void;
    ondelete: (site: RedirectSite) => void;
    onrequestpermission: (site: RedirectSite) => void;
    oncancel: () => void;
  }

  let {
    configuration,
    group,
    category,
    site,
    isNew,
    hasPermission,
    conflicts,
    saving,
    onsave,
    ondelete,
    onrequestpermission,
    oncancel,
  }: Props = $props();

  let name = $state('');
  let enabled = $state(true);
  let sourceBaseUrl = $state('');
  let targetBaseUrl = $state('');
  let matchPathPrefix = $state('');
  let queryMappings = $state<QueryParameterMapping[]>([]);
  let queryRemovals = $state<string[]>([]);
  let newRemovalKey = $state('');
  let showAllValidation = $state(false);

  let trackedIdentity = '';
  let trackedPropEnabled: boolean | undefined;

  function syncFormFromSite(source: RedirectSite) {
    name = source.name;
    enabled = source.enabled;
    sourceBaseUrl = source.sourceBaseUrl;
    targetBaseUrl = source.targetBaseUrl;
    matchPathPrefix = source.matchPathPrefix ?? '';
    queryMappings = source.queryMappings.map((m) => ({ ...m }));
    queryRemovals = [...source.queryRemovals];
    newRemovalKey = '';
    showAllValidation = false;
  }

  $effect(() => {
    const identity = `${site.id}:${isNew}`;
    const nextEnabled = site.enabled;
    if (identity !== trackedIdentity) {
      trackedIdentity = identity;
      trackedPropEnabled = nextEnabled;
      untrack(() => syncFormFromSite(site));
    } else if (trackedPropEnabled !== nextEnabled) {
      trackedPropEnabled = nextEnabled;
      enabled = nextEnabled;
    }
  });

  const draftSite = $derived<RedirectSite>({
    id: site.id,
    name,
    enabled,
    sortOrder: site.sortOrder,
    sourceBaseUrl: sourceBaseUrl.trim(),
    targetBaseUrl: targetBaseUrl.trim(),
    ...(matchPathPrefix.trim() ? { matchPathPrefix: matchPathPrefix.trim() } : {}),
    queryMappings: queryMappings.map((m) => ({
      id: m.id,
      key: m.key.trim(),
      value: m.value,
    })),
    queryRemovals: queryRemovals.map((k) => k.trim()),
  });

  const validation = $derived(validateSite(draftSite));

  function issuesForField(field: string) {
    return validation.issues.filter((i) => i.field === field);
  }

  const disabledReason = $derived(
    getSiteDisabledReason(configuration, group, category, { enabled }),
  );

  function addMappingRow() {
    queryMappings = [...queryMappings, createQueryMapping('', '')];
  }

  function removeMappingRow(id: string) {
    queryMappings = queryMappings.filter((m) => m.id !== id);
  }

  function addRemovalKey() {
    const key = newRemovalKey.trim();
    if (!key) return;
    if (!queryRemovals.includes(key)) {
      queryRemovals = [...queryRemovals, key];
    }
    newRemovalKey = '';
  }

  function removeRemovalKey(index: number) {
    queryRemovals = queryRemovals.filter((_, i) => i !== index);
  }

  function handleResetOrCancel() {
    syncFormFromSite(site);
    oncancel();
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    showAllValidation = true;
    if (!validation.valid) {
      await tick();
      const formEl = event.currentTarget;
      if (formEl instanceof HTMLFormElement) {
        const firstInvalid = formEl.querySelector<HTMLElement>('[aria-invalid="true"]');
        firstInvalid?.focus();
      }
      return;
    }
    onsave(draftSite);
  }
</script>

<section class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
  <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
    <div>
      <div class="flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <span>{group.name}</span>
        <span>/</span>
        <span>{category.name}</span>
      </div>
      <h2 class="mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
        {isNew ? 'New Redirect Site' : name || 'Untitled Site'}
      </h2>
    </div>

    <div class="flex items-center gap-3">
      <label class="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-[var(--text-secondary)]">
        <input
          bind:checked={enabled}
          type="checkbox"
          data-testid="site-enabled-checkbox"
          class="repatho-checkbox"
        />
        <span>Site Enabled</span>
      </label>
      {#if !isNew}
        <button
          type="button"
          data-testid="delete-site-btn"
          class="repatho-btn-danger-subtle rounded-lg px-3 py-1.5 text-xs font-medium"
          onclick={() => ondelete(site)}
        >
          Delete Site
        </button>
      {/if}
    </div>
  </header>

  <div class="space-y-4 p-6">
    <!-- Inherited Disabled Banner -->
    {#if disabledReason && disabledReason !== 'site'}
      <div class="rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-3 text-sm text-[var(--status-warning-text)]">
        <span class="font-semibold">Effectively paused:</span>
        {#if disabledReason === 'extension'}
          Redirects are globally paused. Your site setting is preserved and will resume when Repatho is re-enabled.
        {:else if disabledReason === 'group'}
          Parent group "{group.name}" is disabled. Your site setting is preserved and will recover when the group is re-enabled.
        {:else if disabledReason === 'category'}
          Parent category "{category.name}" is disabled. Your site setting is preserved and will recover when the category is re-enabled.
        {/if}
      </div>
    {/if}

    <!-- Missing Permission Banner -->
    {#if !isNew && enabled && !hasPermission}
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-4 py-3 text-sm text-[var(--status-warning-text)]">
        <div>
          <span class="font-semibold">Host permission required:</span>
          Chrome has not granted access to <code class="font-mono text-xs">{sourceBaseUrl}</code>. This rule is currently inactive.
        </div>
        <button
          type="button"
          data-testid="grant-permission-btn"
          class="cursor-pointer rounded-lg bg-[var(--status-warning-solid)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--status-warning-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          onclick={() => onrequestpermission(draftSite)}
        >
          Grant Permission
        </button>
      </div>
    {/if}

    <!-- Conflict / Loop Banner -->
    {#each conflicts as conflict, i (`${i}-${conflict.code}-${conflict.message}`)}
      <div
        role="alert"
        class={`rounded-lg border px-4 py-3 text-sm ${
          conflict.code === 'CHAIN_WARNING'
            ? 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]'
            : 'border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
        }`}
      >
        <span class="font-semibold">{conflict.code === 'CHAIN_WARNING' ? 'Warning:' : 'Conflict:'}</span>
        {conflict.message}
      </div>
    {/each}

    <form class="space-y-5" novalidate onsubmit={handleSubmit}>
      <div class="grid gap-4 sm:grid-cols-2">
        <div class="min-w-0 sm:col-span-2">
          <label for="site-name" class="block text-sm font-medium text-[var(--text-secondary)]">
            Site Name
          </label>
          <input
            id="site-name"
            bind:value={name}
            type="text"
            data-testid="site-name-input"
            placeholder="e.g., Portal DEV"
            aria-invalid={showAllValidation && issuesForField('name').length > 0 ? 'true' : undefined}
            aria-describedby={showAllValidation && issuesForField('name').length > 0 ? 'site-name-errors' : undefined}
            class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 text-sm"
          />
          {#if showAllValidation && issuesForField('name').length > 0}
            <div id="site-name-errors">
              {#each issuesForField('name') as issue, i (`${i}-${issue.code}`)}
                <p class="mt-1 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
              {/each}
            </div>
          {/if}
        </div>

        <div class="min-w-0">
          <label for="source-base-url" class="block text-sm font-medium text-[var(--text-secondary)]">
            Source Base URL
          </label>
          <input
            id="source-base-url"
            bind:value={sourceBaseUrl}
            type="url"
            data-testid="source-url-input"
            placeholder="https://app-dev.example.com"
            aria-invalid={(showAllValidation || sourceBaseUrl.length > 0) && issuesForField('sourceBaseUrl').length > 0 ? 'true' : undefined}
            aria-describedby={(showAllValidation || sourceBaseUrl.length > 0) && issuesForField('sourceBaseUrl').length > 0 ? 'source-base-url-help source-base-url-errors' : 'source-base-url-help'}
            class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 font-mono text-sm"
          />
          <p id="source-base-url-help" class="mt-1.5 text-xs text-[var(--text-muted)]">
            Origin only (protocol, host, optional port). No path or query string.
          </p>
          {#if (showAllValidation || sourceBaseUrl.length > 0) && issuesForField('sourceBaseUrl').length > 0}
            <div id="source-base-url-errors">
              {#each issuesForField('sourceBaseUrl') as issue, i (`${i}-${issue.code}`)}
                <p class="mt-1 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
              {/each}
            </div>
          {/if}
        </div>

        <div class="min-w-0">
          <label for="target-base-url" class="block text-sm font-medium text-[var(--text-secondary)]">
            Target Base URL
          </label>
          <input
            id="target-base-url"
            bind:value={targetBaseUrl}
            type="url"
            data-testid="target-url-input"
            placeholder="http://localhost:8081"
            aria-invalid={(showAllValidation || targetBaseUrl.length > 0) && issuesForField('targetBaseUrl').length > 0 ? 'true' : undefined}
            aria-describedby={(showAllValidation || targetBaseUrl.length > 0) && issuesForField('targetBaseUrl').length > 0 ? 'target-base-url-help target-base-url-errors' : 'target-base-url-help'}
            class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 font-mono text-sm"
          />
          <p id="target-base-url-help" class="mt-1.5 text-xs text-[var(--text-muted)]">
            Destination origin (supports localhost and private hosts).
          </p>
          {#if (showAllValidation || targetBaseUrl.length > 0) && issuesForField('targetBaseUrl').length > 0}
            <div id="target-base-url-errors">
              {#each issuesForField('targetBaseUrl') as issue, i (`${i}-${issue.code}`)}
                <p class="mt-1 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
              {/each}
            </div>
          {/if}
        </div>

        <div class="min-w-0 sm:col-span-2">
          <label for="match-path-prefix" class="block text-sm font-medium text-[var(--text-secondary)]">
            Match Path Prefix <span class="font-normal text-[var(--text-muted)]">(optional)</span>
          </label>
          <input
            id="match-path-prefix"
            bind:value={matchPathPrefix}
            type="text"
            data-testid="path-prefix-input"
            placeholder="/app"
            aria-invalid={(showAllValidation || matchPathPrefix.length > 0) && issuesForField('matchPathPrefix').length > 0 ? 'true' : undefined}
            aria-describedby={(showAllValidation || matchPathPrefix.length > 0) && issuesForField('matchPathPrefix').length > 0 ? 'match-path-prefix-help match-path-prefix-errors' : 'match-path-prefix-help'}
            class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 font-mono text-sm"
          />
          <p id="match-path-prefix-help" class="mt-1.5 text-xs text-[var(--text-muted)]">
            Segment-boundary match: <code class="font-mono">/app</code> matches <code class="font-mono">/app/login</code>, not <code class="font-mono">/application</code>. Path is always preserved.
          </p>
          {#if (showAllValidation || matchPathPrefix.length > 0) && issuesForField('matchPathPrefix').length > 0}
            <div id="match-path-prefix-errors">
              {#each issuesForField('matchPathPrefix') as issue, i (`${i}-${issue.code}`)}
                <p class="mt-1 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <!-- Query Parameter Mappings -->
      <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-sm font-semibold text-[var(--text-primary)]">Query Parameter Mappings</h3>
            <p class="mt-0.5 text-xs text-[var(--text-muted)]">
              Replaces matching parameters with static values only if already present in the URL. Unmapped parameters (including auth tickets) are preserved.
            </p>
          </div>
          <button
            type="button"
            data-testid="add-query-mapping-btn"
            class="repatho-btn-brand-subtle shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium"
            onclick={addMappingRow}
          >
            + Add Mapping
          </button>
        </div>

        {#if queryMappings.length > 0}
          <div class="mt-3 overflow-x-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)]">
            <table class="w-full min-w-[420px] text-left text-sm">
              <caption class="sr-only">Configured query parameter mappings</caption>
              <thead class="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                <tr>
                  <th scope="col" class="px-3 py-2 font-medium">Parameter</th>
                  <th scope="col" class="px-3 py-2 font-medium">Static replacement value</th>
                  <th scope="col" class="w-20 px-3 py-2 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[var(--border-subtle)]">
                {#each queryMappings as mapping, idx (mapping.id)}
                  <tr>
                    <td class="p-2">
                      <input
                        bind:value={mapping.key}
                        type="text"
                        aria-label={`Query parameter key ${idx + 1}`}
                        data-testid={`mapping-key-${idx}`}
                        placeholder="environment"
                        class="repatho-input w-full min-w-0 rounded-md px-2.5 py-1.5 font-mono text-xs"
                      />
                    </td>
                    <td class="p-2">
                      <input
                        bind:value={mapping.value}
                        type="text"
                        aria-label={`Query parameter value ${idx + 1}`}
                        data-testid={`mapping-value-${idx}`}
                        placeholder="local"
                        class="repatho-input w-full min-w-0 rounded-md px-2.5 py-1.5 font-mono text-xs"
                      />
                    </td>
                    <td class="p-2 text-right">
                      <button
                        type="button"
                        aria-label={`Remove query parameter mapping row ${idx + 1}`}
                        class="cursor-pointer rounded-md px-2 py-1 text-xs text-[var(--status-danger-text)] hover:bg-[var(--status-danger-bg)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        onclick={() => removeMappingRow(mapping.id)}
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="mt-2.5 text-xs text-[var(--text-muted)]">
            No parameter mappings configured.
          </p>
        {/if}

        {#if issuesForField('queryMappings').length > 0}
          <div id="query-mappings-errors" role="alert">
            {#each issuesForField('queryMappings') as issue, i (`${i}-${issue.code}-${issue.message}`)}
              <p class="mt-2 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Query Parameter Removals -->
      <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">Query Parameter Removals</h3>
        <p class="mt-0.5 text-xs text-[var(--text-muted)]">
          Explicitly remove matching query parameters while preserving all others.
        </p>
        <div class="mt-3 flex gap-2">
          <label for="removal-key-input" class="sr-only">Query parameter key to remove</label>
          <input
            id="removal-key-input"
            bind:value={newRemovalKey}
            type="text"
            data-testid="removal-key-input"
            placeholder="e.g., utm_source"
            class="repatho-input min-w-0 flex-1 rounded-lg px-3 py-1.5 font-mono text-xs"
            onkeydown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addRemovalKey();
              }
            }}
          />
          <button
            type="button"
            data-testid="add-removal-btn"
            class="repatho-btn-secondary shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium"
            onclick={addRemovalKey}
          >
            Add Removal
          </button>
        </div>

        {#if queryRemovals.length > 0}
          <div class="mt-3 flex flex-wrap gap-2">
            {#each queryRemovals as key, idx (`${idx}-${key}`)}
              <span class="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]">
                {key}
                <button
                  type="button"
                  aria-label={`Remove ${key} from removals`}
                  class="cursor-pointer rounded px-0.5 text-[var(--text-muted)] hover:text-[var(--status-danger-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  onclick={() => removeRemovalKey(idx)}
                >
                  ×
                </button>
              </span>
            {/each}
          </div>
        {/if}

        {#if issuesForField('queryRemovals').length > 0}
          <div id="query-removals-errors" role="alert">
            {#each issuesForField('queryRemovals') as issue, i (`${i}-${issue.code}-${issue.message}`)}
              <p class="mt-2 text-xs text-[var(--status-danger-text)]">{issue.message}</p>
            {/each}
          </div>
        {/if}
      </div>

      <div class="flex items-center justify-end gap-3 border-t border-[var(--border-subtle)] pt-4">
        <button
          type="button"
          class="repatho-btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
          onclick={handleResetOrCancel}
        >
          {isNew ? 'Cancel' : 'Reset'}
        </button>
        <button
          type="submit"
          disabled={saving}
          data-testid="save-site-btn"
          class="repatho-btn-primary rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Site Rule'}
        </button>
      </div>
    </form>
  </div>
</section>
