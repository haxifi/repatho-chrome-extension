import { STORAGE_KEYS } from './ChromeStorageRepository';

export type ThemeMode = 'dark' | 'light';

export const DEFAULT_THEME: ThemeMode = 'dark';
export const THEME_LOCAL_STORAGE_KEY = 'repatho-theme';

export interface ThemeStorageAreaLike {
  get(keys: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export function normalizeTheme(value: unknown): ThemeMode | null {
  if (value === 'dark' || value === 'light') {
    return value;
  }
  return null;
}

export function resolveInitialTheme(localValue: unknown, persistedValue?: unknown): ThemeMode {
  return normalizeTheme(persistedValue) ?? normalizeTheme(localValue) ?? DEFAULT_THEME;
}

export async function loadPersistedTheme(
  storage: ThemeStorageAreaLike | null,
  localFallback?: unknown,
): Promise<ThemeMode> {
  if (storage) {
    try {
      const result = await storage.get(STORAGE_KEYS.THEME);
      const persisted = normalizeTheme(result[STORAGE_KEYS.THEME]);
      if (persisted) {
        return persisted;
      }
    } catch {
      // Fall back to local/default theme when storage read fails
    }
  }
  return normalizeTheme(localFallback) ?? DEFAULT_THEME;
}

export async function savePersistedTheme(
  storage: ThemeStorageAreaLike | null,
  theme: ThemeMode,
): Promise<void> {
  if (!storage) return;
  await storage.set({ [STORAGE_KEYS.THEME]: theme });
}
