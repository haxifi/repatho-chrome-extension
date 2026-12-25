import {
  CURRENT_SCHEMA_VERSION,
  type RedirectConfiguration,
  type RedirectSite,
} from './models/types';
import type {
  ParsedBaseUrl,
  ValidationIssue,
  ValidationResult,
} from './interfaces';
import { isPlainObject } from './utils';

export type ParseBaseUrlResult =
  | { ok: true; value: ParsedBaseUrl }
  | { ok: false; code: string; error: string };

export type ParsePathPrefixResult =
  | { ok: true; value: string | undefined }
  | { ok: false; code: string; error: string };

export function parseBaseUrl(raw: string): ParseBaseUrlResult {
  if (typeof raw !== 'string') {
    return { ok: false, code: 'INVALID_BASE_URL', error: 'Base URL must be a string.' };
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return { ok: false, code: 'EMPTY_BASE_URL', error: 'Base URL is required.' };
  }

  if (trimmed !== raw || /\s/.test(trimmed)) {
    return {
      ok: false,
      code: 'WHITESPACE_IN_URL',
      error: 'Base URL must not contain whitespace.',
    };
  }

  if (trimmed.includes('?') || trimmed.includes('#')) {
    return {
      ok: false,
      code: 'BASE_URL_HAS_QUERY_OR_HASH',
      error: 'Base URL must not contain query parameters or fragments.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      code: 'INVALID_BASE_URL',
      error: 'Base URL is not a valid HTTP or HTTPS origin.',
    };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      code: 'UNSUPPORTED_SCHEME',
      error: 'Only http:// and https:// protocols are supported.',
    };
  }

  if (parsed.username !== '' || parsed.password !== '') {
    return {
      ok: false,
      code: 'CREDENTIALS_IN_URL',
      error: 'Base URL must not contain embedded credentials.',
    };
  }

  if (!parsed.hostname) {
    return {
      ok: false,
      code: 'MISSING_HOSTNAME',
      error: 'Base URL must include a hostname.',
    };
  }

  if (parsed.pathname !== '/') {
    return {
      ok: false,
      code: 'BASE_URL_HAS_PATH',
      error: 'Base URL must represent an origin only and must not include a path.',
    };
  }

  if (parsed.port === '0') {
    return {
      ok: false,
      code: 'INVALID_PORT',
      error: 'Port 0 is not valid.',
    };
  }

  const scheme = parsed.protocol === 'https:' ? 'https' : 'http';
  return {
    ok: true,
    value: {
      scheme,
      hostname: parsed.hostname,
      port: parsed.port,
      origin: parsed.origin,
    },
  };
}

export function normalizeBaseUrl(raw: string): string | null {
  const result = parseBaseUrl(raw);
  return result.ok ? result.value.origin : null;
}

export function validateAndNormalizePathPrefix(raw?: string): ParsePathPrefixResult {
  if (raw === undefined || raw === '') {
    return { ok: true, value: undefined };
  }

  if (typeof raw !== 'string') {
    return {
      ok: false,
      code: 'INVALID_PATH_PREFIX',
      error: 'Path prefix must be a string.',
    };
  }

  if (/\s/.test(raw)) {
    return {
      ok: false,
      code: 'WHITESPACE_IN_PATH_PREFIX',
      error: 'Path prefix must not contain whitespace.',
    };
  }

  if (/[^\x20-\x7E]/.test(raw)) {
    return {
      ok: false,
      code: 'PATH_PREFIX_NON_ASCII',
      error: 'Path prefix must contain printable ASCII characters only (percent-encode non-ASCII paths).',
    };
  }

  if (!raw.startsWith('/')) {
    return {
      ok: false,
      code: 'PATH_PREFIX_MISSING_LEADING_SLASH',
      error: 'Path prefix must start with "/".',
    };
  }

  if (raw.includes('?') || raw.includes('#')) {
    return {
      ok: false,
      code: 'PATH_PREFIX_HAS_QUERY_OR_HASH',
      error: 'Path prefix must not contain "?" or "#".',
    };
  }

  if (raw.includes('\\')) {
    return {
      ok: false,
      code: 'PATH_PREFIX_BACKSLASH',
      error: 'Path prefix must use forward slashes ("/") instead of backslashes ("\\").',
    };
  }

  if (raw.includes('//')) {
    return {
      ok: false,
      code: 'PATH_PREFIX_EMPTY_SEGMENT',
      error: 'Path prefix must not contain empty segments ("//").',
    };
  }

  const segments = raw.split('/').slice(1);
  if (segments.some((seg) => seg === '.' || seg === '..')) {
    return {
      ok: false,
      code: 'PATH_PREFIX_DOT_SEGMENT',
      error: 'Path prefix must not contain "." or ".." segments.',
    };
  }

  const normalized = raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
  return { ok: true, value: normalized };
}

export function isValidQueryKey(key: unknown): key is string {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  if (trimmed.length === 0 || trimmed !== key) return false;
  // eslint-disable-next-line no-control-regex
  return !/[\x00-\x1F\x7F\s=&#?]/.test(key);
}

export function validateSite(site: RedirectSite): ValidationResult {
  const issues: ValidationIssue[] = [];
  const entityId = typeof site.id === 'string' ? site.id : undefined;

  if (!entityId || entityId.trim().length === 0) {
    issues.push({
      code: 'INVALID_ID',
      field: 'id',
      message: 'Site must have a non-empty identifier.',
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  if (!site.name || typeof site.name !== 'string' || site.name.trim().length === 0) {
    issues.push({
      code: 'EMPTY_NAME',
      field: 'name',
      message: 'Site name is required.',
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  const sourceParsed = parseBaseUrl(site.sourceBaseUrl);
  if (!sourceParsed.ok) {
    issues.push({
      code: sourceParsed.code,
      field: 'sourceBaseUrl',
      message: `Source Base URL: ${sourceParsed.error}`,
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  const targetParsed = parseBaseUrl(site.targetBaseUrl);
  if (!targetParsed.ok) {
    issues.push({
      code: targetParsed.code,
      field: 'targetBaseUrl',
      message: `Target Base URL: ${targetParsed.error}`,
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  if (sourceParsed.ok && targetParsed.ok && sourceParsed.value.origin === targetParsed.value.origin) {
    issues.push({
      code: 'SELF_REDIRECT',
      field: 'targetBaseUrl',
      message: 'Target Base URL cannot be the same as Source Base URL (self-referencing redirect).',
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  const prefixParsed = validateAndNormalizePathPrefix(site.matchPathPrefix);
  if (!prefixParsed.ok) {
    issues.push({
      code: prefixParsed.code,
      field: 'matchPathPrefix',
      message: prefixParsed.error,
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  }

  const mappedKeys = new Set<string>();
  const mappingIds = new Set<string>();
  if (!Array.isArray(site.queryMappings)) {
    issues.push({
      code: 'INVALID_QUERY_MAPPINGS',
      field: 'queryMappings',
      message: 'Query mappings must be an array.',
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  } else {
    for (const mapping of site.queryMappings) {
      if (!isPlainObject(mapping)) {
        issues.push({
          code: 'INVALID_QUERY_MAPPING',
          field: 'queryMappings',
          message: 'Each query mapping must be an object.',
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
        continue;
      }

      if (typeof mapping.id !== 'string' || mapping.id.trim().length === 0) {
        issues.push({
          code: 'INVALID_ID',
          field: 'queryMappings',
          message: 'Query mapping must have a non-empty identifier.',
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      } else if (mappingIds.has(mapping.id)) {
        issues.push({
          code: 'DUPLICATE_ID',
          field: 'queryMappings',
          message: `Duplicate query mapping id "${mapping.id}".`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      } else {
        mappingIds.add(mapping.id);
      }

      if (!isValidQueryKey(mapping.key)) {
        issues.push({
          code: 'INVALID_QUERY_KEY',
          field: 'queryMappings',
          message: `Invalid query parameter key "${String(mapping.key)}". Keys must be non-empty and free of whitespace, =, &, #, or ?.`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      } else if (mappedKeys.has(mapping.key)) {
        issues.push({
          code: 'DUPLICATE_QUERY_MAPPING',
          field: 'queryMappings',
          message: `Duplicate query mapping for parameter "${mapping.key}".`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      } else {
        mappedKeys.add(mapping.key);
      }

      if (typeof mapping.value !== 'string') {
        issues.push({
          code: 'INVALID_QUERY_VALUE',
          field: 'queryMappings',
          message: `Query mapping value for "${String(mapping.key)}" must be a string.`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      }
    }
  }

  const removalKeys = new Set<string>();
  if (!Array.isArray(site.queryRemovals)) {
    issues.push({
      code: 'INVALID_QUERY_REMOVALS',
      field: 'queryRemovals',
      message: 'Query removals must be an array.',
      severity: 'error',
      ...(entityId !== undefined ? { entityId } : {}),
    });
  } else {
    for (const removalKey of site.queryRemovals) {
      if (!isValidQueryKey(removalKey)) {
        issues.push({
          code: 'INVALID_QUERY_REMOVAL_KEY',
          field: 'queryRemovals',
          message: `Invalid query removal key "${String(removalKey)}".`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
        continue;
      }

      if (removalKeys.has(removalKey)) {
        issues.push({
          code: 'DUPLICATE_QUERY_REMOVAL',
          field: 'queryRemovals',
          message: `Duplicate query removal for parameter "${removalKey}".`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      } else {
        removalKeys.add(removalKey);
      }

      if (mappedKeys.has(removalKey)) {
        issues.push({
          code: 'CONFLICTING_QUERY_PARAM',
          field: 'queryRemovals',
          message: `Parameter "${removalKey}" cannot be configured for both replacement and removal.`,
          severity: 'error',
          ...(entityId !== undefined ? { entityId } : {}),
        });
      }
    }
  }

  return {
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues,
  };
}

export function validateConfiguration(config: unknown): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!isPlainObject(config)) {
    return {
      valid: false,
      issues: [
        {
          code: 'INVALID_CONFIGURATION',
          field: 'root',
          message: 'Configuration must be a JSON object.',
          severity: 'error',
        },
      ],
    };
  }

  if (
    typeof config.schemaVersion !== 'number' ||
    !Number.isInteger(config.schemaVersion) ||
    config.schemaVersion < 1
  ) {
    issues.push({
      code: 'INVALID_SCHEMA_VERSION',
      field: 'schemaVersion',
      message: 'schemaVersion must be a positive integer.',
      severity: 'error',
    });
  } else if (config.schemaVersion > CURRENT_SCHEMA_VERSION) {
    issues.push({
      code: 'UNSUPPORTED_SCHEMA_VERSION',
      field: 'schemaVersion',
      message: `Unsupported schemaVersion ${config.schemaVersion}. Maximum supported is ${CURRENT_SCHEMA_VERSION}.`,
      severity: 'error',
    });
  }

  if (!isPlainObject(config.settings)) {
    issues.push({
      code: 'INVALID_SETTINGS',
      field: 'settings',
      message: 'settings must be an object.',
      severity: 'error',
    });
  } else {
    if (typeof config.settings.enabled !== 'boolean') {
      issues.push({
        code: 'INVALID_SETTINGS_ENABLED',
        field: 'settings.enabled',
        message: 'settings.enabled must be a boolean.',
        severity: 'error',
      });
    }
    if (typeof config.settings.showNotifications !== 'boolean') {
      issues.push({
        code: 'INVALID_SETTINGS_NOTIFICATIONS',
        field: 'settings.showNotifications',
        message: 'settings.showNotifications must be a boolean.',
        severity: 'error',
      });
    }
  }

  if (!Array.isArray(config.groups)) {
    issues.push({
      code: 'INVALID_GROUPS',
      field: 'groups',
      message: 'groups must be an array.',
      severity: 'error',
    });
    return { valid: false, issues };
  }

  const seenIds = new Set<string>();
  const trackId = (id: unknown, field: string) => {
    if (typeof id !== 'string' || id.trim().length === 0) {
      issues.push({
        code: 'INVALID_ID',
        field,
        message: `${field} must have a non-empty string id.`,
        severity: 'error',
      });
      return;
    }
    if (seenIds.has(id)) {
      issues.push({
        code: 'DUPLICATE_ID',
        field,
        message: `Duplicate entity id "${id}".`,
        severity: 'error',
        entityId: id,
      });
    } else {
      seenIds.add(id);
    }
  };

  for (const rawGroup of config.groups) {
    if (!isPlainObject(rawGroup)) {
      issues.push({
        code: 'INVALID_GROUP',
        field: 'groups',
        message: 'Each group must be an object.',
        severity: 'error',
      });
      continue;
    }
    const groupId = typeof rawGroup.id === 'string' ? rawGroup.id : undefined;
    trackId(rawGroup.id, 'group.id');

    if (typeof rawGroup.name !== 'string' || rawGroup.name.trim().length === 0) {
      issues.push({
        code: 'EMPTY_NAME',
        field: 'group.name',
        message: 'Group name is required.',
        severity: 'error',
        ...(groupId !== undefined ? { entityId: groupId } : {}),
      });
    }
    if (rawGroup.description !== undefined && typeof rawGroup.description !== 'string') {
      issues.push({
        code: 'INVALID_GROUP_DESCRIPTION',
        field: 'group.description',
        message: 'Group description must be a string.',
        severity: 'error',
        ...(groupId !== undefined ? { entityId: groupId } : {}),
      });
    }
    if (typeof rawGroup.enabled !== 'boolean') {
      issues.push({
        code: 'INVALID_ENABLED',
        field: 'group.enabled',
        message: 'Group enabled must be a boolean.',
        severity: 'error',
        ...(groupId !== undefined ? { entityId: groupId } : {}),
      });
    }
    if (typeof rawGroup.sortOrder !== 'number' || !Number.isFinite(rawGroup.sortOrder)) {
      issues.push({
        code: 'INVALID_SORT_ORDER',
        field: 'group.sortOrder',
        message: 'Group sortOrder must be a finite number.',
        severity: 'error',
        ...(groupId !== undefined ? { entityId: groupId } : {}),
      });
    }
    if (!Array.isArray(rawGroup.categories)) {
      issues.push({
        code: 'INVALID_CATEGORIES',
        field: 'group.categories',
        message: 'Group categories must be an array.',
        severity: 'error',
        ...(groupId !== undefined ? { entityId: groupId } : {}),
      });
      continue;
    }

    for (const rawCategory of rawGroup.categories) {
      if (!isPlainObject(rawCategory)) {
        issues.push({
          code: 'INVALID_CATEGORY',
          field: 'categories',
          message: 'Each category must be an object.',
          severity: 'error',
          ...(groupId !== undefined ? { entityId: groupId } : {}),
        });
        continue;
      }
      const categoryId = typeof rawCategory.id === 'string' ? rawCategory.id : undefined;
      trackId(rawCategory.id, 'category.id');

      if (typeof rawCategory.name !== 'string' || rawCategory.name.trim().length === 0) {
        issues.push({
          code: 'EMPTY_NAME',
          field: 'category.name',
          message: 'Category name is required.',
          severity: 'error',
          ...(categoryId !== undefined ? { entityId: categoryId } : {}),
        });
      }
      if (typeof rawCategory.enabled !== 'boolean') {
        issues.push({
          code: 'INVALID_ENABLED',
          field: 'category.enabled',
          message: 'Category enabled must be a boolean.',
          severity: 'error',
          ...(categoryId !== undefined ? { entityId: categoryId } : {}),
        });
      }
      if (typeof rawCategory.sortOrder !== 'number' || !Number.isFinite(rawCategory.sortOrder)) {
        issues.push({
          code: 'INVALID_SORT_ORDER',
          field: 'category.sortOrder',
          message: 'Category sortOrder must be a finite number.',
          severity: 'error',
          ...(categoryId !== undefined ? { entityId: categoryId } : {}),
        });
      }
      if (!Array.isArray(rawCategory.sites)) {
        issues.push({
          code: 'INVALID_SITES',
          field: 'category.sites',
          message: 'Category sites must be an array.',
          severity: 'error',
          ...(categoryId !== undefined ? { entityId: categoryId } : {}),
        });
        continue;
      }

      for (const rawSite of rawCategory.sites) {
        if (!isPlainObject(rawSite)) {
          issues.push({
            code: 'INVALID_SITE',
            field: 'sites',
            message: 'Each site must be an object.',
            severity: 'error',
            ...(categoryId !== undefined ? { entityId: categoryId } : {}),
          });
          continue;
        }
        const siteId = typeof rawSite.id === 'string' ? rawSite.id : undefined;
        trackId(rawSite.id, 'site.id');

        if (typeof rawSite.enabled !== 'boolean') {
          issues.push({
            code: 'INVALID_ENABLED',
            field: 'site.enabled',
            message: 'Site enabled must be a boolean.',
            severity: 'error',
            ...(siteId !== undefined ? { entityId: siteId } : {}),
          });
        }
        if (typeof rawSite.sortOrder !== 'number' || !Number.isFinite(rawSite.sortOrder)) {
          issues.push({
            code: 'INVALID_SORT_ORDER',
            field: 'site.sortOrder',
            message: 'Site sortOrder must be a finite number.',
            severity: 'error',
            ...(siteId !== undefined ? { entityId: siteId } : {}),
          });
        }
        if (!Array.isArray(rawSite.queryMappings)) {
          issues.push({
            code: 'INVALID_QUERY_MAPPINGS',
            field: 'site.queryMappings',
            message: 'Site queryMappings must be an array.',
            severity: 'error',
            ...(siteId !== undefined ? { entityId: siteId } : {}),
          });
        }
        if (!Array.isArray(rawSite.queryRemovals)) {
          issues.push({
            code: 'INVALID_QUERY_REMOVALS',
            field: 'site.queryRemovals',
            message: 'Site queryRemovals must be an array.',
            severity: 'error',
            ...(siteId !== undefined ? { entityId: siteId } : {}),
          });
        }

        if (Array.isArray(rawSite.queryMappings) && Array.isArray(rawSite.queryRemovals)) {
          for (const mapping of rawSite.queryMappings) {
            if (isPlainObject(mapping)) {
              trackId(mapping.id, 'queryMapping.id');
            }
          }
          const siteValidation = validateSite(rawSite as unknown as RedirectSite);
          for (const issue of siteValidation.issues) {
            if (issue.code !== 'INVALID_ID' && issue.code !== 'DUPLICATE_ID') {
              issues.push(issue);
            }
          }
        }
      }
    }
  }

  return {
    valid: issues.every((issue) => issue.severity !== 'error'),
    issues,
  };
}

export function assertValidConfiguration(config: unknown): RedirectConfiguration {
  const result = validateConfiguration(config);
  if (!result.valid) {
    const details = result.issues.map((i) => `${i.field}: ${i.message}`).join('; ');
    throw new Error(`Invalid configuration: ${details}`);
  }
  return config as RedirectConfiguration;
}
