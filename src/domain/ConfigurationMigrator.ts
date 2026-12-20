import {
  CURRENT_SCHEMA_VERSION,
  type RedirectConfiguration,
} from './models/types';
import {
  createDefaultConfiguration,
  createDefaultSettings,
  generateId,
} from './models/defaults';
import type { StorageLoadResult } from './interfaces';
import { validateConfiguration } from './UrlValidator';
import { isPlainObject } from './utils';

export type MigrationStep = (data: Record<string, unknown>) => Record<string, unknown>;

const MIGRATIONS: Record<number, MigrationStep> = {
  // Future migrations (e.g. 1 -> 2) will be registered here.
};

export function runMigrationSteps(
  initialData: Record<string, unknown>,
  fromVersion: number,
  targetVersion: number,
  registry: Record<number, MigrationStep> = MIGRATIONS,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let working = { ...initialData };
  let version = fromVersion;
  while (version < targetVersion) {
    const step = registry[version];
    if (!step) {
      return {
        ok: false,
        error: `Missing migration step from schemaVersion ${version} to ${version + 1}.`,
      };
    }
    working = step(working);
    version++;
  }
  return { ok: true, data: working };
}

/**
 * Normalizes a legacy unversioned (v0) configuration without masking structural corruption:
 * non-array collections or invalid settings types are preserved verbatim so schema validation
 * detects corruption and safely triggers backup recovery rather than silently wiping data.
 */
function sanitizeImportedOrLegacyV0(
  raw: Record<string, unknown>,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  if (!Array.isArray(raw.groups)) {
    return {
      ok: false,
      error: 'Legacy configuration is missing a valid groups array.',
    };
  }
  if (raw.settings !== undefined && !isPlainObject(raw.settings)) {
    return {
      ok: false,
      error: 'Legacy configuration settings must be an object.',
    };
  }

  const defaultSettings = createDefaultSettings();
  const rawSettings = isPlainObject(raw.settings) ? raw.settings : {};

  const groups = raw.groups.map((g, gIdx) => {
    if (!isPlainObject(g)) return g;
    const categories = Array.isArray(g.categories)
      ? g.categories.map((c, cIdx) => {
          if (!isPlainObject(c)) return c;
          const sites = Array.isArray(c.sites)
            ? c.sites.map((s, sIdx) => {
                if (!isPlainObject(s)) return s;
                const rest = { ...s };
                delete rest.ruleId;
                delete rest.activeRuleId;
                return {
                  id: typeof s.id === 'string' && s.id.trim() ? s.id : generateId(),
                  name: s.name,
                  enabled: typeof s.enabled === 'boolean' ? s.enabled : true,
                  sortOrder: typeof s.sortOrder === 'number' ? s.sortOrder : sIdx,
                  sourceBaseUrl: s.sourceBaseUrl,
                  targetBaseUrl: s.targetBaseUrl,
                  ...(typeof s.matchPathPrefix === 'string' && s.matchPathPrefix.length > 0
                    ? { matchPathPrefix: s.matchPathPrefix }
                    : s.matchPathPrefix !== undefined
                      ? { matchPathPrefix: s.matchPathPrefix }
                      : {}),
                  queryMappings: s.queryMappings !== undefined ? s.queryMappings : [],
                  queryRemovals: s.queryRemovals !== undefined ? s.queryRemovals : [],
                };
              })
            : c.sites;

          return {
            id: typeof c.id === 'string' && c.id.trim() ? c.id : generateId(),
            name: c.name,
            enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
            sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : cIdx,
            sites,
          };
        })
      : g.categories;

    return {
      id: typeof g.id === 'string' && g.id.trim() ? g.id : generateId(),
      name: g.name,
      ...(typeof g.description === 'string' && g.description.length > 0
        ? { description: g.description }
        : g.description !== undefined && g.description !== ''
          ? { description: g.description }
          : {}),
      enabled: typeof g.enabled === 'boolean' ? g.enabled : true,
      sortOrder: typeof g.sortOrder === 'number' ? g.sortOrder : gIdx,
      categories,
    };
  });

  return {
    ok: true,
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      groups,
      settings: {
        enabled:
          typeof rawSettings.enabled === 'boolean'
            ? rawSettings.enabled
            : defaultSettings.enabled,
        showNotifications:
          typeof rawSettings.showNotifications === 'boolean'
            ? rawSettings.showNotifications
            : defaultSettings.showNotifications,
      },
    },
  };
}

/**
 * Validates and migrates raw persisted or imported configuration data.
 * Never silently discards corrupted user configurations: on failure, returns
 * a safe default configuration alongside `recoveredFromError: true` and `rawBackup`.
 */
export function migrateAndValidateConfiguration(raw: unknown): StorageLoadResult {
  if (raw === undefined || raw === null) {
    return {
      configuration: createDefaultConfiguration(),
      recoveredFromError: false,
    };
  }

  if (!isPlainObject(raw)) {
    return {
      configuration: createDefaultConfiguration(),
      recoveredFromError: true,
      errorMessage: 'Stored configuration is corrupted (not a JSON object).',
      rawBackup: raw,
    };
  }

  const rawVersion = raw.schemaVersion;
  let working: Record<string, unknown> = { ...raw };
  let migratedFromVersion: number | undefined;

  if (rawVersion === undefined) {
    const legacy = sanitizeImportedOrLegacyV0(working);
    if (!legacy.ok) {
      return {
        configuration: createDefaultConfiguration(),
        recoveredFromError: true,
        errorMessage: legacy.error,
        rawBackup: raw,
      };
    }
    migratedFromVersion = 0;
    working = legacy.data;
  } else if (typeof rawVersion !== 'number' || !Number.isInteger(rawVersion) || rawVersion < 1) {
    return {
      configuration: createDefaultConfiguration(),
      recoveredFromError: true,
      errorMessage: `Invalid schemaVersion "${String(rawVersion)}".`,
      rawBackup: raw,
    };
  } else if (rawVersion > CURRENT_SCHEMA_VERSION) {
    return {
      configuration: createDefaultConfiguration(),
      recoveredFromError: true,
      errorMessage: `Configuration schemaVersion ${rawVersion} is newer than supported version ${CURRENT_SCHEMA_VERSION}.`,
      rawBackup: raw,
    };
  } else if (rawVersion < CURRENT_SCHEMA_VERSION) {
    migratedFromVersion = rawVersion;
    const stepResult = runMigrationSteps(working, rawVersion, CURRENT_SCHEMA_VERSION);
    if (!stepResult.ok) {
      return {
        configuration: createDefaultConfiguration(),
        recoveredFromError: true,
        errorMessage: stepResult.error,
        rawBackup: raw,
      };
    }
    working = stepResult.data;
  }

  const validation = validateConfiguration(working);
  if (!validation.valid) {
    return {
      configuration: createDefaultConfiguration(),
      recoveredFromError: true,
      errorMessage: validation.issues.map((i) => `${i.field}: ${i.message}`).join('; '),
      validationIssues: validation.issues,
      rawBackup: raw,
    };
  }

  return {
    configuration: working as unknown as RedirectConfiguration,
    recoveredFromError: false,
    ...(migratedFromVersion !== undefined ? { migratedFromVersion } : {}),
  };
}

/**
 * Strips any runtime-only fields and exports a clean schema-versioned configuration object.
 */
export function prepareConfigurationForExport(
  config: RedirectConfiguration,
): RedirectConfiguration {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    settings: {
      enabled: config.settings.enabled,
      showNotifications: config.settings.showNotifications,
    },
    groups: config.groups.map((group) => ({
      id: group.id,
      name: group.name,
      ...(group.description !== undefined && group.description !== ''
        ? { description: group.description }
        : {}),
      enabled: group.enabled,
      sortOrder: group.sortOrder,
      categories: group.categories.map((category) => ({
        id: category.id,
        name: category.name,
        enabled: category.enabled,
        sortOrder: category.sortOrder,
        sites: category.sites.map((site) => ({
          id: site.id,
          name: site.name,
          enabled: site.enabled,
          sortOrder: site.sortOrder,
          sourceBaseUrl: site.sourceBaseUrl,
          targetBaseUrl: site.targetBaseUrl,
          ...(site.matchPathPrefix !== undefined && site.matchPathPrefix !== ''
            ? { matchPathPrefix: site.matchPathPrefix }
            : {}),
          queryMappings: site.queryMappings.map((mapping) => ({
            id: mapping.id,
            key: mapping.key,
            value: mapping.value,
          })),
          queryRemovals: [...site.queryRemovals],
        })),
      })),
    })),
  };
}
