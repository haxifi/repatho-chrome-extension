<script lang="ts">
  import { modalDialog } from '../utils/dialogA11y';

  interface Props {
    open: boolean;
    mode: 'create-group' | 'edit-group' | 'create-category' | 'edit-category';
    initialName?: string;
    initialDescription?: string;
    onsave: (payload: { name: string; description?: string }) => void;
    oncancel: () => void;
  }

  let {
    open,
    mode,
    initialName = '',
    initialDescription = '',
    onsave,
    oncancel,
  }: Props = $props();

  let name = $state('');
  let description = $state('');
  let error = $state<string | null>(null);

  $effect(() => {
    if (open) {
      name = initialName;
      description = initialDescription;
      error = null;
    }
  });

  const isGroupMode = $derived(mode === 'create-group' || mode === 'edit-group');

  const heading = $derived.by(() => {
    switch (mode) {
      case 'create-group':
        return 'New Group';
      case 'edit-group':
        return 'Edit Group';
      case 'create-category':
        return 'New Category';
      case 'edit-category':
        return 'Edit Category';
    }
  });

  function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      error = 'Name is required.';
      const formEl = event.currentTarget;
      if (formEl instanceof HTMLFormElement) {
        formEl.querySelector<HTMLElement>('#entity-name-input')?.focus();
      }
      return;
    }
    onsave({
      name: trimmed,
      ...(isGroupMode ? { description: description.trim() } : {}),
    });
  }
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-4 backdrop-blur-[2px]"
    role="dialog"
    aria-modal="true"
    aria-labelledby="group-cat-modal-title"
    use:modalDialog={{ onClose: oncancel, initialFocusSelector: '#entity-name-input' }}
  >
    <form
      novalidate
      class="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-modal)] p-6 shadow-[var(--shadow-modal)]"
      onsubmit={handleSubmit}
    >
      <h2 id="group-cat-modal-title" class="text-base font-semibold text-[var(--text-primary)]">
        {heading}
      </h2>

      <div class="mt-4 space-y-4">
        <div>
          <label for="entity-name-input" class="block text-sm font-medium text-[var(--text-secondary)]">
            Name
          </label>
          <input
            id="entity-name-input"
            bind:value={name}
            type="text"
            placeholder="e.g., Enterprise Portal or DEV"
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? 'entity-name-error' : undefined}
            oninput={() => {
              if (error) error = null;
            }}
            class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 text-sm"
          />
          {#if error}
            <p id="entity-name-error" role="alert" class="mt-1 text-xs text-[var(--status-danger-text)]">{error}</p>
          {/if}
        </div>

        {#if isGroupMode}
          <div>
            <label for="group-desc-input" class="block text-sm font-medium text-[var(--text-secondary)]">
              Description <span class="font-normal text-[var(--text-muted)]">(optional)</span>
            </label>
            <input
              id="group-desc-input"
              bind:value={description}
              type="text"
              placeholder="Optional context for this group"
              class="repatho-input mt-1.5 block w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>
        {/if}
      </div>

      <div class="mt-6 flex justify-end gap-2.5">
        <button
          type="button"
          class="repatho-btn-secondary rounded-lg px-3.5 py-2 text-sm font-medium"
          onclick={oncancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          class="repatho-btn-primary rounded-lg px-3.5 py-2 text-sm font-medium"
        >
          Save
        </button>
      </div>
    </form>
  </div>
{/if}
