<script lang="ts">
  import { modalDialog } from '../utils/dialogA11y';

  interface Props {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    destructive?: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  }

  let {
    open,
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    destructive = true,
    onconfirm,
    oncancel,
  }: Props = $props();
</script>

{#if open}
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-backdrop)] p-4 backdrop-blur-[2px]"
    role="dialog"
    aria-modal="true"
    aria-labelledby="confirm-dialog-title"
    aria-describedby="confirm-dialog-message"
    use:modalDialog={{
      onClose: oncancel,
      initialFocusSelector: destructive ? '[data-dialog-cancel]' : '[data-dialog-confirm]',
    }}
  >
    <div class="w-full max-w-md rounded-xl border border-[var(--border-default)] bg-[var(--bg-modal)] p-6 shadow-[var(--shadow-modal)]">
      <h2 id="confirm-dialog-title" class="text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h2>
      <p id="confirm-dialog-message" class="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
        {message}
      </p>
      <div class="mt-6 flex justify-end gap-2.5">
        <button
          type="button"
          data-dialog-cancel
          class="repatho-btn-secondary rounded-lg px-3.5 py-2 text-sm font-medium"
          onclick={oncancel}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          data-dialog-confirm
          class={`cursor-pointer rounded-lg px-3.5 py-2 text-sm font-medium text-white focus-visible:outline-none ${
            destructive
              ? 'bg-[var(--status-danger-solid)] hover:bg-[var(--status-danger-solid-hover)] focus-visible:ring-2 focus-visible:ring-[var(--status-danger-border)]'
              : 'repatho-btn-primary'
          }`}
          onclick={onconfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
{/if}
