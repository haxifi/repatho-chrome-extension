import { describe, expect, it } from 'vitest';
import {
  DEFAULT_THEME,
  loadPersistedTheme,
  normalizeTheme,
  resolveInitialTheme,
  savePersistedTheme,
} from '@/src/infrastructure/storage/ThemeStorage';
import { STORAGE_KEYS } from '@/src/infrastructure/storage/ChromeStorageRepository';
import { InMemoryStorageArea } from '../integration/ChromeMocks';

describe('ThemeStorage', () => {
  it('defaults to dark theme on fresh installation or invalid inputs', () => {
    expect(DEFAULT_THEME).toBe('dark');
    expect(normalizeTheme(undefined)).toBeNull();
    expect(normalizeTheme('system')).toBeNull();
    expect(normalizeTheme('light')).toBe('light');
    expect(normalizeTheme('dark')).toBe('dark');
    expect(resolveInitialTheme(null, undefined)).toBe('dark');
    expect(resolveInitialTheme('invalid', 'invalid')).toBe('dark');
  });

  it('prefers persisted chrome storage over local fallback and saves theme updates', async () => {
    const storage = new InMemoryStorageArea();

    expect(await loadPersistedTheme(storage, null)).toBe('dark');

    await savePersistedTheme(storage, 'light');
    expect(storage.store.get(STORAGE_KEYS.THEME)).toBe('light');
    expect(await loadPersistedTheme(storage, 'dark')).toBe('light');

    await savePersistedTheme(storage, 'dark');
    expect(storage.store.get(STORAGE_KEYS.THEME)).toBe('dark');
    expect(await loadPersistedTheme(storage, 'light')).toBe('dark');
  });

  it('falls back safely when chrome storage throws', async () => {
    const failingStorage = {
      async get() {
        throw new Error('Storage unavailable');
      },
      async set() {
        throw new Error('Storage unavailable');
      },
    };

    expect(await loadPersistedTheme(failingStorage, 'light')).toBe('light');
    expect(await loadPersistedTheme(failingStorage, null)).toBe('dark');
  });
});
