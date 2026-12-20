import type { RedirectSite } from './models/types';
import { parseBaseUrl, validateAndNormalizePathPrefix } from './UrlValidator';

/**
 * Checks whether a pathname matches an optional path prefix respecting segment boundaries.
 * For example, prefix "/app" matches "/app", "/app/", and "/app/login",
 * but does NOT match "/application/login".
 */
export function matchesPathPrefix(pathname: string, matchPathPrefix?: string): boolean {
  const prefixResult = validateAndNormalizePathPrefix(matchPathPrefix);
  if (!prefixResult.ok) {
    return false;
  }

  const normalizedPrefix = prefixResult.value;
  if (!normalizedPrefix || normalizedPrefix === '/') {
    return pathname.startsWith('/');
  }

  return pathname === normalizedPrefix || pathname.startsWith(`${normalizedPrefix}/`);
}

/**
 * Checks whether a candidate URL matches a RedirectSite's exact origin
 * (protocol, hostname, port) and optional segment-boundary path prefix.
 */
export function matchesSiteUrl(site: RedirectSite, candidateUrl: string | URL): boolean {
  const sourceResult = parseBaseUrl(site.sourceBaseUrl);
  if (!sourceResult.ok) {
    return false;
  }

  let parsedCandidate: URL;
  try {
    parsedCandidate =
      candidateUrl instanceof URL ? candidateUrl : new URL(candidateUrl);
  } catch {
    return false;
  }

  if (parsedCandidate.protocol !== 'http:' && parsedCandidate.protocol !== 'https:') {
    return false;
  }

  if (parsedCandidate.origin !== sourceResult.value.origin) {
    return false;
  }

  return matchesPathPrefix(parsedCandidate.pathname, site.matchPathPrefix);
}
