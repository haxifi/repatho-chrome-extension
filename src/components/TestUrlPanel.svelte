<script lang="ts">
  import type { TestUrlMatchResult } from '../application/RedirectService';

  interface Props {
    simulate: (rawUrl: string) => Promise<TestUrlMatchResult>;
  }

  let { simulate }: Props = $props();

  let testInput = $state('');
  let result = $state<TestUrlMatchResult | null>(null);
  let copied = $state(false);
  let copyError = $state<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  function clearCopyTimer() {
    if (copyTimer !== null) {
      clearTimeout(copyTimer);
      copyTimer = null;
    }
  }

  $effect(() => () => {
    clearCopyTimer();
  });

  async function runSimulation(event: SubmitEvent) {
    event.preventDefault();
    const raw = testInput.trim();
    clearCopyTimer();
    if (!raw) {
      result = null;
      return;
    }
    result = await simulate(raw);
    copied = false;
    copyError = null;
  }

  async function copyOutput() {
    const output = result?.transformResult.transformedUrl;
    if (!output) return;
    clearCopyTimer();
    copyError = null;
    try {
      await navigator.clipboard.writeText(output);
      copied = true;
      copyTimer = setTimeout(() => {
        copied = false;
        copyTimer = null;
      }, 2000);
    } catch {
      copied = false;
      copyError = 'Could not copy output URL to clipboard.';
    }
  }
</script>

<section class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-card)]">
  <h2 class="text-base font-semibold text-[var(--text-primary)]">Test URL Simulator</h2>
  <p class="mt-1 text-xs text-[var(--text-muted)]">
    Verify how Repatho matches and transforms a full navigation URL before navigating.
  </p>

  <form class="mt-4 flex flex-col gap-2.5 sm:flex-row" onsubmit={runSimulation}>
    <label for="test-url-input" class="sr-only">Test URL</label>
    <input
      id="test-url-input"
      bind:value={testInput}
      type="text"
      data-testid="test-url-input"
      placeholder="https://example.com/app/login?ticketId=ABC123&environment=dev#top"
      class="repatho-input min-w-0 flex-1 rounded-lg px-3 py-2 font-mono text-xs"
    />
    <button
      type="submit"
      data-testid="run-test-url-btn"
      class="repatho-btn-primary shrink-0 rounded-lg px-4 py-2 text-xs font-semibold"
    >
      Test URL
    </button>
  </form>

  <div aria-live="polite">
    {#if result}
      <div class="mt-4 rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4 text-xs">
        {#if !result.transformResult.matched}
          <p class="font-medium text-[var(--text-primary)]">No configured rule matched this URL.</p>
          {#if result.transformResult.reason}
            <p class="mt-1 break-words text-[var(--text-muted)]">{result.transformResult.reason}</p>
          {/if}
        {:else}
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-2">
              <span class="truncate font-semibold text-[var(--text-primary)]">Matched: {result.matchedSiteName}</span>
              <span
                class={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  result.effectiveEnabled &&
                  result.hasPermission &&
                  !result.blockedByConflict &&
                  result.transformResult.redirected
                    ? 'bg-[var(--status-success-bg)] text-[var(--status-success-text)]'
                    : result.effectiveEnabled && result.blockedByConflict
                      ? 'bg-[var(--status-danger-bg)] text-[var(--status-danger-text)]'
                      : 'bg-[var(--status-warning-bg)] text-[var(--status-warning-text)]'
                }`}
              >
                {!result.effectiveEnabled
                  ? `Paused (${result.disabledBy})`
                  : result.blockedByConflict
                    ? `Blocked (${result.blockedByConflict.code === 'REDIRECT_LOOP' ? 'Loop' : 'Conflict'})`
                    : !result.hasPermission
                      ? 'Missing Host Permission'
                      : !result.transformResult.redirected
                        ? 'No Change'
                        : 'Will Redirect'}
              </span>
            </div>
            {#if result.transformResult.transformedUrl}
              <button
                type="button"
                class="repatho-btn-secondary shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium"
                onclick={copyOutput}
              >
                {copied ? 'Copied' : 'Copy Output'}
              </button>
            {/if}
          </div>

          {#if copied}
            <span class="sr-only" role="status">Output URL copied to clipboard.</span>
          {/if}
          {#if copyError}
            <p role="alert" class="mt-2 text-[11px] text-[var(--status-danger-text)]">{copyError}</p>
          {/if}
          {#if !result.transformResult.redirected && result.transformResult.reason}
            <p class="mt-2 break-words text-[11px] text-[var(--text-muted)]">{result.transformResult.reason}</p>
          {/if}

          <div class="mt-3 space-y-1.5 font-mono text-[11px]">
            <div class="break-all text-[var(--text-muted)]">
              <span class="font-sans font-semibold text-[var(--text-secondary)]">Input: </span>
              {result.transformResult.originalUrl}
            </div>
            {#if result.transformResult.transformedUrl}
              <div class="break-all text-[var(--brand-text)]">
                <span class="font-sans font-semibold text-[var(--text-primary)]">Output: </span>
                <span data-testid="test-url-output">{result.transformResult.transformedUrl}</span>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
</section>
