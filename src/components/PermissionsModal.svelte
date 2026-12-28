<script lang="ts">
  import type { EffectiveSiteEntry } from '../domain/interfaces';
  import { buildOriginPermissionEntries } from '../application/PermissionService';
  import { modalDialog } from '../utils/dialogA11y';

  interface Props {
    open: boolean;
    grantedOrigins: string[];
    sites: EffectiveSiteEntry[];
    onrevoke: (originPattern: string) => Promise<boolean>;
    onclose: () => void;
  }

  let { open, grantedOrigins, sites, onrevoke, onclose }: Props = $props();

  const originEntries = $derived.by(() => {
    if (!open) return [];
    return buildOriginPermissionEntries(grantedOrigins, sites);
  });
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-4 backdrop-blur-[2px]"
    role="dialog"
    aria-modal="true"
    aria-labelledby="permissions-modal-title"
    aria-describedby="permissions-modal-description"
    use:modalDialog={{ onClose: onclose }}
  >
    <div class="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-modal)] shadow-[var(--shadow-modal)]">
      <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <div>
          <h2 id="permissions-modal-title" class="text-base font-semibold text-[var(--text-primary)]">
            Granted Host Permissions
          </h2>
          <p id="permissions-modal-description" class="mt-0.5 text-xs text-[var(--text-muted)]">
            Repatho requests host permissions strictly per configured source origin. Revoking access immediately deactivates matching rules.
          </p>
        </div>
        <button
          type="button"
          class="cursor-pointer rounded-md px-2.5 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          onclick={onclose}
        >
          Close
        </button>
      </div>

      <div class="flex-1 overflow-y-auto p-6">
        {#if originEntries.length === 0}
          <div class="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-elevated)] p-6 text-center text-xs text-[var(--text-muted)]">
            No optional host permissions are currently granted.
          </div>
        {:else}
          <ul class="space-y-2.5" data-testid="granted-origins-list">
            {#each originEntries as item (item.origin)}
              <li class="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] px-4 py-3">
                <div class="min-w-0">
                  <div class="truncate font-mono text-xs font-semibold text-[var(--text-primary)]">
                    {item.origin}
                  </div>
                  <div class="mt-0.5 text-[11px] text-[var(--text-muted)]">
                    {#if item.usedBy.length > 0}
                      Used by: {item.usedBy.join(', ')}
                    {:else}
                      Unused by current rules (safe to revoke)
                    {/if}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label={`Revoke permission for ${item.origin}`}
                  class="repatho-btn-danger-subtle shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium"
                  onclick={() => void onrevoke(item.origin)}
                >
                  Revoke
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </div>
  </div>
{/if}
