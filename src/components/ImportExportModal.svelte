<script lang="ts">
  import type { RedirectConfiguration } from '../domain/models/types';
  import type { ImportConfigurationResult } from '../application/ConfigurationService';
  import { modalDialog } from '../utils/dialogA11y';

  const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;
  const MAX_DISPLAYED_ISSUES = 25;

  interface Props {
    open: boolean;
    exportJson: () => string;
    validateImport: (jsonText: string) => ImportConfigurationResult;
    onimport: (config: RedirectConfiguration) => void;
    onclose: () => void;
  }

  let { open, exportJson, validateImport, onimport, onclose }: Props = $props();

  let rawImportText = $state('');
  let confirmOverwrite = $state(false);
  let copiedExport = $state(false);
  let copyExportError = $state<string | null>(null);
  let fileReadError = $state<string | null>(null);
  let copiedExportTimer: ReturnType<typeof setTimeout> | null = null;

  function clearCopyTimer() {
    if (copiedExportTimer !== null) {
      clearTimeout(copiedExportTimer);
      copiedExportTimer = null;
    }
  }

  $effect(() => {
    if (!open) {
      rawImportText = '';
      confirmOverwrite = false;
      copiedExport = false;
      copyExportError = null;
      fileReadError = null;
      clearCopyTimer();
    }
    return () => {
      clearCopyTimer();
    };
  });

  const parsedResult = $derived.by<ImportConfigurationResult | null>(() => {
    if (!open || !rawImportText.trim()) return null;
    return validateImport(rawImportText);
  });

  const displayedIssues = $derived(
    parsedResult && !parsedResult.valid
      ? parsedResult.validation.issues.slice(0, MAX_DISPLAYED_ISSUES)
      : [],
  );

  const hiddenIssueCount = $derived(
    parsedResult && !parsedResult.valid
      ? Math.max(0, parsedResult.validation.issues.length - MAX_DISPLAYED_ISSUES)
      : 0,
  );

  const importStats = $derived.by(() => {
    const cfg = parsedResult?.configuration;
    if (!cfg) return null;
    let categories = 0;
    let sites = 0;
    for (const g of cfg.groups) {
      categories += g.categories.length;
      for (const c of g.categories) {
        sites += c.sites.length;
      }
    }
    return {
      groups: cfg.groups.length,
      categories,
      sites,
      schemaVersion: cfg.schemaVersion,
    };
  });

  function downloadExport() {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `repatho-config-v1-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyExport() {
    clearCopyTimer();
    copyExportError = null;
    try {
      await navigator.clipboard.writeText(exportJson());
      copiedExport = true;
      copiedExportTimer = setTimeout(() => {
        copiedExport = false;
        copiedExportTimer = null;
      }, 2000);
    } catch {
      copiedExport = false;
      copyExportError = 'Could not copy JSON to clipboard.';
    }
  }

  function handleFileSelect(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    fileReadError = null;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      fileReadError = `Selected file exceeds the 2 MB import limit (${Math.ceil(file.size / (1024 * 1024))} MB).`;
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      rawImportText = typeof reader.result === 'string' ? reader.result : '';
      confirmOverwrite = false;
    };
    reader.onerror = () => {
      fileReadError = 'Unable to read the selected JSON file.';
    };
    reader.readAsText(file);
  }

  function handleApplyImport() {
    if (!parsedResult?.valid || !parsedResult.configuration || !confirmOverwrite) {
      return;
    }
    onimport(parsedResult.configuration);
    rawImportText = '';
    confirmOverwrite = false;
    fileReadError = null;
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-4 backdrop-blur-[2px]"
    role="dialog"
    aria-modal="true"
    aria-labelledby="import-export-title"
    use:modalDialog={{ onClose: onclose }}
  >
    <div class="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-xl border border-[var(--border-default)] bg-[var(--bg-modal)] shadow-[var(--shadow-modal)]">
      <div class="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
        <h2 id="import-export-title" class="text-base font-semibold text-[var(--text-primary)]">
          Import / Export Configuration
        </h2>
        <button
          type="button"
          class="cursor-pointer rounded-md px-2.5 py-1 text-sm text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          onclick={onclose}
        >
          Close
        </button>
      </div>

      <div class="space-y-5 overflow-y-auto p-6">
        <!-- Export -->
        <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">Export Configuration</h3>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Downloads your complete Repatho hierarchy, settings, and schema version as JSON. Active Chrome rule IDs are excluded and regenerated automatically on import.
          </p>
          <div class="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              data-testid="download-export-btn"
              class="repatho-btn-primary rounded-lg px-3.5 py-2 text-xs font-medium"
              onclick={downloadExport}
            >
              Download JSON File
            </button>
            <button
              type="button"
              data-testid="copy-export-btn"
              class="repatho-btn-secondary rounded-lg px-3.5 py-2 text-xs font-medium"
              onclick={copyExport}
            >
              {copiedExport ? 'Copied JSON!' : 'Copy JSON to Clipboard'}
            </button>
          </div>
          {#if copyExportError}
            <p role="alert" class="mt-2 text-xs text-[var(--status-danger-text)]">{copyExportError}</p>
          {/if}
        </div>

        <!-- Import -->
        <div class="rounded-xl border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4">
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">Import Configuration</h3>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Select a JSON backup file or paste JSON below. Configurations are strictly validated before importing.
          </p>

          <div class="mt-3">
            <label class="repatho-btn-secondary inline-block rounded-lg px-3 py-1.5 text-xs font-medium focus-within:border-[var(--focus-ring)] focus-within:shadow-[0_0_0_3px_var(--focus-ring-soft)]">
              Choose JSON File
              <input
                type="file"
                accept=".json,application/json"
                data-testid="import-file-input"
                class="sr-only"
                onchange={handleFileSelect}
              />
            </label>
          </div>

          <label for="import-json-textarea" class="sr-only">Configuration JSON</label>
          <textarea
            id="import-json-textarea"
            bind:value={rawImportText}
            rows="6"
            data-testid="import-json-textarea"
            placeholder="Paste exported configuration JSON here..."
            aria-invalid={fileReadError || (parsedResult && !parsedResult.valid) ? 'true' : undefined}
            aria-describedby={fileReadError
              ? 'import-file-error'
              : parsedResult && !parsedResult.valid
                ? 'import-validation-errors'
                : undefined}
            oninput={() => {
              if (fileReadError) fileReadError = null;
            }}
            class="repatho-input mt-3 block w-full rounded-lg p-3 font-mono text-xs"
          ></textarea>

          {#if fileReadError}
            <div
              id="import-file-error"
              role="alert"
              class="mt-3 rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-3 text-xs text-[var(--status-danger-text)]"
            >
              {fileReadError}
            </div>
          {/if}

          {#if parsedResult && !parsedResult.valid}
            <div
              id="import-validation-errors"
              role="status"
              aria-live="polite"
              class="mt-3 max-h-40 overflow-y-auto rounded-lg border border-[var(--status-danger-border)] bg-[var(--status-danger-bg)] p-3"
            >
              <p class="text-xs font-semibold text-[var(--status-danger-text)]">Import validation failed:</p>
              <ul class="mt-1 list-disc space-y-0.5 pl-4 text-xs text-[var(--status-danger-text)]">
                {#each displayedIssues as issue, i (`${i}-${issue.code}`)}
                  <li>{issue.field}: {issue.message}</li>
                {/each}
              </ul>
              {#if hiddenIssueCount > 0}
                <p class="mt-1.5 text-[11px] text-[var(--status-danger-text)]">
                  ...and {hiddenIssueCount} more validation issue(s).
                </p>
              {/if}
            </div>
          {/if}

          {#if parsedResult?.valid && importStats}
            <div class="mt-3 space-y-3 rounded-lg border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-3">
              <p class="text-xs font-semibold text-[var(--status-success-text)]">
                Valid configuration (schema v{importStats.schemaVersion}):
                {importStats.groups} group(s), {importStats.categories} category(ies), {importStats.sites} site(s).
              </p>
              <label class="flex cursor-pointer items-start gap-2 text-xs text-[var(--text-primary)]">
                <input
                  bind:checked={confirmOverwrite}
                  type="checkbox"
                  data-testid="confirm-import-overwrite"
                  class="repatho-checkbox mt-0.5"
                />
                <span>
                  I confirm replacing my current configuration with this imported configuration.
                </span>
              </label>
              <button
                type="button"
                disabled={!confirmOverwrite}
                data-testid="apply-import-btn"
                class="cursor-pointer rounded-lg bg-[var(--status-success-solid)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--status-success-solid-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-40"
                onclick={handleApplyImport}
              >
                Replace Configuration &amp; Sync Rules
              </button>
            </div>
          {/if}
        </div>
      </div>
    </div>
  </div>
{/if}
