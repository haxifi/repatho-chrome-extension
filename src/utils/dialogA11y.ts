export interface ModalDialogOptions {
  onClose: () => void;
  initialFocusSelector?: string;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const openDialogStack: HTMLElement[] = [];

function isVisibleFocusable(element: HTMLElement): boolean {
  if (element.hasAttribute('disabled') || element.hasAttribute('hidden')) {
    return false;
  }
  if (element.closest('[hidden], [inert], [aria-hidden="true"]')) {
    return false;
  }
  const style = window.getComputedStyle(element);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter(isVisibleFocusable);
}

/**
 * Svelte action providing accessible modal behavior:
 * - tracks an open-modal stack so Escape only closes the topmost dialog
 * - moves initial focus inside the dialog cleanly
 * - traps Tab / Shift+Tab navigation inside the dialog
 * - restores focus to the triggering element on unmount
 */
export function modalDialog(node: HTMLElement, options: ModalDialogOptions) {
  let currentOptions = options;
  const previousActive =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  openDialogStack.push(node);

  if (!node.hasAttribute('tabindex')) {
    node.setAttribute('tabindex', '-1');
  }

  const focusInitial = () => {
    if (!node.isConnected) return;

    const preferred = currentOptions.initialFocusSelector
      ? node.querySelector<HTMLElement>(currentOptions.initialFocusSelector)
      : null;

    if (preferred && isVisibleFocusable(preferred)) {
      preferred.focus();
      return;
    }

    const focusables = getFocusableElements(node);
    const first = focusables[0];
    if (first) {
      first.focus();
    } else {
      node.focus();
    }
  };

  queueMicrotask(focusInitial);

  const handleKeyDown = (event: KeyboardEvent) => {
    if (openDialogStack[openDialogStack.length - 1] !== node) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      currentOptions.onClose();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    const focusables = getFocusableElements(node);
    if (focusables.length === 0) {
      event.preventDefault();
      node.focus();
      return;
    }

    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    const active = document.activeElement;
    const inside = active instanceof HTMLElement && node.contains(active);

    if (event.shiftKey) {
      if (!inside || active === first || active === node) {
        event.preventDefault();
        last.focus();
      }
    } else if (!inside || active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  window.addEventListener('keydown', handleKeyDown, true);

  return {
    update(nextOptions: ModalDialogOptions) {
      currentOptions = nextOptions;
    },
    destroy() {
      window.removeEventListener('keydown', handleKeyDown, true);
      const stackIdx = openDialogStack.lastIndexOf(node);
      if (stackIdx !== -1) {
        openDialogStack.splice(stackIdx, 1);
      }
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    },
  };
}
