import {
  CURRENT_SCHEMA_VERSION,
  type ExtensionSettings,
  type QueryParameterMapping,
  type RedirectCategory,
  type RedirectConfiguration,
  type RedirectGroup,
  type RedirectSite,
} from './types';

/**
 * Generates a stable unique identifier using crypto.randomUUID when available,
 * falling back to RFC4122-shaped random hex bytes.
 */
export function generateId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createDefaultSettings(): ExtensionSettings {
  return {
    enabled: true,
    showNotifications: true,
  };
}

export function createDefaultConfiguration(): RedirectConfiguration {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    groups: [],
    settings: createDefaultSettings(),
  };
}

export function createEmptyGroup(
  overrides: Partial<Omit<RedirectGroup, 'id' | 'categories'>> & {
    id?: string;
    categories?: RedirectCategory[];
  } = {},
): RedirectGroup {
  return {
    id: overrides.id ?? generateId(),
    name: overrides.name ?? 'New Group',
    ...(overrides.description !== undefined ? { description: overrides.description } : {}),
    enabled: overrides.enabled ?? true,
    sortOrder: overrides.sortOrder ?? 0,
    categories: overrides.categories ?? [],
  };
}

export function createEmptyCategory(
  overrides: Partial<Omit<RedirectCategory, 'id' | 'sites'>> & {
    id?: string;
    sites?: RedirectSite[];
  } = {},
): RedirectCategory {
  return {
    id: overrides.id ?? generateId(),
    name: overrides.name ?? 'New Category',
    enabled: overrides.enabled ?? true,
    sortOrder: overrides.sortOrder ?? 0,
    sites: overrides.sites ?? [],
  };
}

export function createEmptySite(
  overrides: Partial<Omit<RedirectSite, 'id' | 'queryMappings' | 'queryRemovals'>> & {
    id?: string;
    queryMappings?: QueryParameterMapping[];
    queryRemovals?: string[];
  } = {},
): RedirectSite {
  return {
    id: overrides.id ?? generateId(),
    name: overrides.name ?? 'New Site',
    enabled: overrides.enabled ?? true,
    sortOrder: overrides.sortOrder ?? 0,
    sourceBaseUrl: overrides.sourceBaseUrl ?? '',
    targetBaseUrl: overrides.targetBaseUrl ?? '',
    ...(overrides.matchPathPrefix !== undefined
      ? { matchPathPrefix: overrides.matchPathPrefix }
      : {}),
    queryMappings: overrides.queryMappings ?? [],
    queryRemovals: overrides.queryRemovals ?? [],
  };
}

export function createQueryMapping(
  key = '',
  value = '',
  id?: string,
): QueryParameterMapping {
  return {
    id: id ?? generateId(),
    key,
    value,
  };
}
