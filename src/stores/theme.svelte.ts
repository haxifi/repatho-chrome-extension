import { STORAGE_KEYS } from '../infrastructure/storage/ChromeStorageRepository';
import {
  DEFAULT_THEME,
  THEME_LOCAL_STORAGE_KEY,
  loadPersistedTheme,
  normalizeTheme,
  savePersistedTheme,
  type ThemeMode,
  type ThemeStorageAreaLike,
} from '../infrastructure/storage/ThemeStorage';

export type { ThemeMode };

export function readStoredLocalTheme(): ThemeMode | null {
  if (typeof window === 'undefined') return null;
  try {
    return normalizeTheme(window.localStorage.getItem(THEME_LOCAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeStoredLocalTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(THEME_LOCAL_STORAGE_KEY, theme);
  } catch {
    // Ignore storage restriction errors in sandboxed contexts
  }
}

export function applyDocumentTheme(theme: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
}

/**
 * Synchronously resolves and applies the initial theme before Svelte mounts
 * to eliminate any light/dark startup flash, defaulting to Dark Mode.
 */
export function bootstrapInitialTheme(): ThemeMode {
  const initial = readStoredLocalTheme() ?? DEFAULT_THEME;
  applyDocumentTheme(initial);

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const root = document.documentElement;
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          root.classList.add('theme-ready');
        });
      });
    } else {
      root.classList.add('theme-ready');
    }
  }

  return initial;
}

export function createThemeState(storageOverride?: ThemeStorageAreaLike) {
  let theme = $state<ThemeMode>(readStoredLocalTheme() ?? DEFAULT_THEME);
  let explicitUserChange = false;

  const getChromeStorage = (): ThemeStorageAreaLike | null => {
    if (storageOverride) return storageOverride;
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      return chrome.storage.local;
    }
    return null;
  };

  async function setTheme(next: ThemeMode): Promise<void> {
    explicitUserChange = true;
    theme = next;
    applyDocumentTheme(next);
    writeStoredLocalTheme(next);

    try {
      await savePersistedTheme(getChromeStorage(), next);
    } catch {
      // Keep localStorage & in-memory state if extension storage write fails
    }
  }

  async function toggleTheme(): Promise<void> {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    await setTheme(next);
  }

  async function loadFromStorage(): Promise<ThemeMode> {
    const resolved = await loadPersistedTheme(getChromeStorage(), readStoredLocalTheme());
    if (!explicitUserChange) {
      theme = resolved;
      applyDocumentTheme(resolved);
      if (readStoredLocalTheme() !== null || resolved !== DEFAULT_THEME) {
        writeStoredLocalTheme(resolved);
      }
    }
    return theme;
  }

  function connect(): () => void {
    applyDocumentTheme(theme);
    void loadFromStorage();

    const handleChromeStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const change = changes[STORAGE_KEYS.THEME];
      if (!change) return;
      explicitUserChange = true;
      const next = normalizeTheme(change.newValue) ?? DEFAULT_THEME;
      theme = next;
      applyDocumentTheme(next);
      writeStoredLocalTheme(next);
    };

    const handleWindowStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== THEME_LOCAL_STORAGE_KEY) return;
      explicitUserChange = true;
      const next = normalizeTheme(event.newValue) ?? DEFAULT_THEME;
      theme = next;
      applyDocumentTheme(next);
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleChromeStorageChanged);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleWindowStorage);
    }

    return () => {
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(handleChromeStorageChanged);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleWindowStorage);
      }
    };
  }

  return {
    get current() {
      return theme;
    },
    get isDark() {
      return theme === 'dark';
    },
    setTheme,
    toggleTheme,
    loadFromStorage,
    connect,
  };
}
