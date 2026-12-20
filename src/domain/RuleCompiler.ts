import type { RedirectConfiguration, RedirectSite } from './models/types';
import type { CompilationResult, CompiledDnrRule } from './interfaces';
import { getEffectiveActiveSites } from './Hierarchy';
import { detectConflicts } from './ConflictDetector';
import { parseBaseUrl, validateAndNormalizePathPrefix } from './UrlValidator';

const MAX_RULE_ID = 2_147_483_646;

/**
 * Computes a deterministic positive 31-bit integer DNR rule ID from a stable site ID.
 */
export function generateDeterministicRuleId(
  siteId: string,
  usedIds: Set<number>,
): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < siteId.length; i++) {
    hash ^= siteId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }

  let candidate = (hash % MAX_RULE_ID) + 1;
  while (usedIds.has(candidate)) {
    candidate = (candidate % MAX_RULE_ID) + 1;
  }
  usedIds.add(candidate);
  return candidate;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Builds an RE2-compatible regexFilter that enforces exact origin matching
 * (scheme, hostname, port) and segment-boundary path prefix matching.
 */
export function buildExactOriginRegexFilter(
  sourceOrigin: string,
  matchPathPrefix?: string,
): string {
  const parsed = parseBaseUrl(sourceOrigin);
  if (!parsed.ok) {
    throw new Error(`Cannot build regexFilter for invalid source "${sourceOrigin}": ${parsed.error}`);
  }

  const { scheme, hostname, port } = parsed.value;
  const prefixResult = validateAndNormalizePathPrefix(matchPathPrefix);
  if (!prefixResult.ok) {
    throw new Error(`Cannot build regexFilter for invalid path prefix "${matchPathPrefix}": ${prefixResult.error}`);
  }

  const escapedHost = escapeRegex(hostname);
  const defaultPort = scheme === 'https' ? '443' : '80';
  const portPattern =
    port !== '' ? `:${escapeRegex(port)}` : `(?::${defaultPort})?`;

  const prefix = prefixResult.value;
  const pathPattern =
    !prefix || prefix === '/'
      ? '(?:[/?#]|$)'
      : `${escapeRegex(prefix)}(?:[/?#]|$)`;

  return `^${scheme}://${escapedHost}${portPattern}${pathPattern}`;
}

export function computeRulePriority(matchPathPrefix?: string): number {
  const prefixResult = validateAndNormalizePathPrefix(matchPathPrefix);
  if (!prefixResult.ok || !prefixResult.value || prefixResult.value === '/') {
    return 1;
  }
  const segmentCount = prefixResult.value.split('/').filter(Boolean).length;
  return 10 + segmentCount * 10;
}

export class RuleCompiler {
  compileConfiguration(config: RedirectConfiguration): CompilationResult {
    const activeSites = getEffectiveActiveSites(config);
    return this.compileSites(activeSites);
  }

  compileSites(sites: RedirectSite[]): CompilationResult {
    const { conflicts, blockedSiteIds } = detectConflicts(sites);

    const eligibleSites = sites
      .filter((site) => !blockedSiteIds.has(site.id))
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

    const usedIds = new Set<number>();
    const rules: CompiledDnrRule[] = [];
    const skippedSiteIds = Array.from(blockedSiteIds);

    for (const site of eligibleSites) {
      const source = parseBaseUrl(site.sourceBaseUrl);
      const target = parseBaseUrl(site.targetBaseUrl);
      const prefix = validateAndNormalizePathPrefix(site.matchPathPrefix);

      if (!source.ok || !target.ok || !prefix.ok) {
        skippedSiteIds.push(site.id);
        continue;
      }

      const id = generateDeterministicRuleId(site.id, usedIds);
      const regexFilter = buildExactOriginRegexFilter(
        source.value.origin,
        prefix.value,
      );
      const priority = computeRulePriority(prefix.value);

      const hasQueryTransform =
        site.queryMappings.length > 0 || site.queryRemovals.length > 0;

      const queryTransform = hasQueryTransform
        ? {
            ...(site.queryMappings.length > 0
              ? {
                  addOrReplaceParams: site.queryMappings.map((mapping) => ({
                    key: mapping.key,
                    value: mapping.value,
                    replaceOnly: true as const,
                  })),
                }
              : {}),
            ...(site.queryRemovals.length > 0
              ? { removeParams: [...site.queryRemovals] }
              : {}),
          }
        : undefined;

      rules.push({
        id,
        siteId: site.id,
        siteName: site.name,
        sourceOrigin: source.value.origin,
        targetOrigin: target.value.origin,
        priority,
        action: {
          type: 'redirect',
          redirect: {
            transform: {
              scheme: target.value.scheme,
              host: target.value.hostname,
              port: target.value.port,
              ...(queryTransform ? { queryTransform } : {}),
            },
          },
        },
        condition: {
          regexFilter,
          isUrlFilterCaseSensitive: true,
          resourceTypes: ['main_frame'],
        },
      });
    }

    rules.sort((a, b) => a.id - b.id);

    return {
      rules,
      conflicts,
      skippedSiteIds,
    };
  }
}
