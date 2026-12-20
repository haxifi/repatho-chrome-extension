import type { EffectiveSiteEntry, PermissionChecker } from '../domain/interfaces';
import { parseBaseUrl } from '../domain/UrlValidator';

export interface ChromePermissionsApiLike {
  contains(permissions: chrome.permissions.Permissions): Promise<boolean>;
  request(permissions: chrome.permissions.Permissions): Promise<boolean>;
  remove(permissions: chrome.permissions.Permissions): Promise<boolean>;
  getAll(): Promise<chrome.permissions.Permissions>;
}

/**
 * Converts a validated http/https Base URL into a Chrome origin match pattern.
 * Chrome match patterns must not include port numbers (e.g., https://example.com:8443 -> https://example.com/*).
 */
export function toChromeOriginPattern(baseUrl: string): string {
  const parsed = parseBaseUrl(baseUrl);
  if (!parsed.ok) {
    throw new Error(`Invalid base URL for permission pattern: ${parsed.error}`);
  }
  return `${parsed.value.scheme}://${parsed.value.hostname}/*`;
}

/**
 * Checks whether a base URL is covered by a list/set of granted Chrome origin patterns,
 * including exact host patterns and scheme/wildcard patterns declared in optional_host_permissions.
 */
export function hasMatchingGrantedOrigin(
  baseUrl: string,
  grantedOrigins: ReadonlySet<string> | readonly string[],
): boolean {
  const parsed = parseBaseUrl(baseUrl);
  if (!parsed.ok) return false;

  const exactPattern = `${parsed.value.scheme}://${parsed.value.hostname}/*`;
  const schemeWildcard = `${parsed.value.scheme}://*/*`;
  const has = (pattern: string) =>
    Array.isArray(grantedOrigins)
      ? grantedOrigins.includes(pattern)
      : (grantedOrigins as ReadonlySet<string>).has(pattern);

  return (
    has(exactPattern) ||
    has(schemeWildcard) ||
    has('<all_urls>') ||
    has('*://*/*')
  );
}

export interface OriginPermissionUsage {
  origin: string;
  usedBy: string[];
}

export function buildOriginPermissionEntries(
  grantedOrigins: readonly string[],
  sites: readonly EffectiveSiteEntry[],
): OriginPermissionUsage[] {
  const usedPatterns = new Map<string, string[]>();
  for (const entry of sites) {
    try {
      const pattern = toChromeOriginPattern(entry.site.sourceBaseUrl);
      const list = usedPatterns.get(pattern) ?? [];
      list.push(entry.site.name);
      usedPatterns.set(pattern, list);
    } catch {
      // Skip invalid site URLs
    }
  }

  return grantedOrigins.map((origin) => ({
    origin,
    usedBy: usedPatterns.get(origin) ?? [],
  }));
}

export class PermissionService implements PermissionChecker {
  private readonly permissionsApi: ChromePermissionsApiLike;

  constructor(permissionsApi?: ChromePermissionsApiLike) {
    this.permissionsApi = permissionsApi ?? chrome.permissions;
  }

  async hasOriginPermission(baseUrl: string): Promise<boolean> {
    try {
      const pattern = toChromeOriginPattern(baseUrl);
      return await this.permissionsApi.contains({ origins: [pattern] });
    } catch {
      return false;
    }
  }

  async requestOriginPermission(baseUrl: string): Promise<boolean> {
    const pattern = toChromeOriginPattern(baseUrl);
    const alreadyGranted = await this.permissionsApi.contains({ origins: [pattern] });
    if (alreadyGranted) {
      return true;
    }

    const granted = await this.permissionsApi.request({ origins: [pattern] });
    if (!granted) {
      return false;
    }

    return await this.permissionsApi.contains({ origins: [pattern] });
  }

  async removeOriginPattern(originPattern: string): Promise<boolean> {
    return await this.permissionsApi.remove({ origins: [originPattern] });
  }

  async getGrantedOrigins(): Promise<string[]> {
    const all = await this.permissionsApi.getAll();
    return all.origins ?? [];
  }
}
