import type { RedirectSite } from './models/types';
import type { UrlTransformResult } from './interfaces';
import { matchesSiteUrl } from './UrlMatcher';
import { parseBaseUrl, validateSite } from './UrlValidator';

function decodeQueryComponent(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/\+/g, ' '));
  } catch {
    return raw.replace(/\+/g, ' ');
  }
}

/**
 * Transforms a raw query string (`?a=1&b=2` or `a=1&b=2`) preserving exact raw
 * percent-encoding (`%20` vs `+`) and valueless flags (`?flag`) for untouched parameters,
 * matching Chrome declarativeNetRequest queryTransform behavior.
 */
export function transformRawSearch(
  rawSearch: string,
  site: Pick<RedirectSite, 'queryMappings' | 'queryRemovals'>,
): string {
  const withoutQuestion = rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch;
  if (withoutQuestion.length === 0) {
    return '';
  }

  const removalSet = new Set(site.queryRemovals);
  const mappingByKey = new Map<string, string>();
  for (const mapping of site.queryMappings) {
    mappingByKey.set(mapping.key, mapping.value);
  }

  const appliedMappedKeys = new Set<string>();
  const keptTokens: string[] = [];

  for (const token of withoutQuestion.split('&')) {
    if (token.length === 0) {
      continue;
    }

    const eqIndex = token.indexOf('=');
    const rawKey = eqIndex >= 0 ? token.slice(0, eqIndex) : token;
    const decodedKey = decodeQueryComponent(rawKey);

    if (removalSet.has(decodedKey)) {
      continue;
    }

    const mappedValue = mappingByKey.get(decodedKey);
    if (mappedValue !== undefined && !appliedMappedKeys.has(decodedKey)) {
      appliedMappedKeys.add(decodedKey);
      keptTokens.push(`${rawKey}=${encodeURIComponent(mappedValue)}`);
      continue;
    }

    keptTokens.push(token);
  }

  return keptTokens.length > 0 ? `?${keptTokens.join('&')}` : '';
}

/**
 * Applies selective query parameter removals and replacements to URLSearchParams.
 *
 * Deterministic duplicate behavior (matching Chrome declarativeNetRequest
 * queryTransform with replaceOnly: true):
 * - Removed keys delete all occurrences of that key.
 * - Mapped keys replace only the first occurrence when the key already exists
 *   (replaceOnly semantics) and preserve any subsequent duplicate occurrences.
 * - Unrelated parameters (including dynamic tickets and unrelated duplicates)
 *   are preserved verbatim in their original order.
 */
export function transformSearchParams(
  searchParams: URLSearchParams,
  site: Pick<RedirectSite, 'queryMappings' | 'queryRemovals'>,
): URLSearchParams {
  const removalSet = new Set(site.queryRemovals);
  const mappingByKey = new Map<string, string>();
  for (const mapping of site.queryMappings) {
    mappingByKey.set(mapping.key, mapping.value);
  }

  const next = new URLSearchParams();
  const appliedMappedKeys = new Set<string>();

  for (const [key, value] of searchParams.entries()) {
    if (removalSet.has(key)) {
      continue;
    }

    const mappedValue = mappingByKey.get(key);
    if (mappedValue !== undefined && !appliedMappedKeys.has(key)) {
      next.append(key, mappedValue);
      appliedMappedKeys.add(key);
      continue;
    }

    next.append(key, value);
  }

  return next;
}

/**
 * Transforms an input URL according to a RedirectSite configuration without
 * relying on browser extension APIs or manual string concatenation.
 */
export function transformUrl(site: RedirectSite, rawUrl: string): UrlTransformResult {
  const validation = validateSite(site);
  if (!validation.valid) {
    return {
      matched: false,
      redirected: false,
      originalUrl: rawUrl,
      reason: validation.issues.map((i) => i.message).join('; '),
    };
  }

  let parsedInput: URL;
  try {
    parsedInput = new URL(rawUrl);
  } catch {
    return {
      matched: false,
      redirected: false,
      originalUrl: rawUrl,
      reason: 'Input URL is not valid.',
    };
  }

  if (!matchesSiteUrl(site, parsedInput)) {
    return {
      matched: false,
      redirected: false,
      originalUrl: rawUrl,
    };
  }

  const targetParsed = parseBaseUrl(site.targetBaseUrl);
  if (!targetParsed.ok) {
    return {
      matched: false,
      redirected: false,
      originalUrl: rawUrl,
      reason: targetParsed.error,
    };
  }

  const transformed = new URL(targetParsed.value.origin);
  transformed.pathname = parsedInput.pathname;

  if (site.queryMappings.length > 0 || site.queryRemovals.length > 0) {
    transformed.search = transformRawSearch(parsedInput.search, site);
  } else {
    transformed.search = parsedInput.search;
  }

  transformed.hash = parsedInput.hash;

  const transformedUrl = transformed.toString();
  if (transformedUrl === parsedInput.toString()) {
    return {
      matched: true,
      redirected: false,
      originalUrl: rawUrl,
      transformedUrl,
      reason: 'Transformed URL equals original URL.',
    };
  }

  return {
    matched: true,
    redirected: true,
    originalUrl: rawUrl,
    transformedUrl,
  };
}
