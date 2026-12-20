import type { RedirectSite } from './models/types';
import type { ConflictInfo } from './interfaces';
import {
  parseBaseUrl,
  validateAndNormalizePathPrefix,
  validateSite,
} from './UrlValidator';

interface NormalizedSiteNode {
  key: string;
  site: RedirectSite;
  sourceOrigin: string;
  targetOrigin: string;
  pathPrefix: string | undefined;
  priority: number;
}

function normalizePrefix(prefix: string | undefined): string {
  return !prefix || prefix === '/' ? '' : prefix;
}

function priorityForNormalizedPrefix(normalizedPrefix: string): number {
  if (!normalizedPrefix) return 1;
  const segmentCount = normalizedPrefix.split('/').filter(Boolean).length;
  return 10 + segmentCount * 10;
}

function prefixesCanOverlap(prefixA: string | undefined, prefixB: string | undefined): boolean {
  const normA = normalizePrefix(prefixA);
  const normB = normalizePrefix(prefixB);
  if (!normA || !normB) {
    return true;
  }
  return (
    normA === normB ||
    normA.startsWith(`${normB}/`) ||
    normB.startsWith(`${normA}/`)
  );
}

/**
 * Returns true if `coverPrefix` matches every path matched by `narrowPrefix`.
 */
function prefixCovers(coverPrefix: string | undefined, narrowPrefix: string | undefined): boolean {
  const cover = normalizePrefix(coverPrefix);
  const narrow = normalizePrefix(narrowPrefix);
  if (!cover) return true;
  if (!narrow) return false;
  return narrow === cover || narrow.startsWith(`${cover}/`);
}

export interface ConflictDetectionResult {
  conflicts: ConflictInfo[];
  blockedSiteIds: Set<string>;
}

/**
 * Analyzes a set of active (or candidate) RedirectSites to detect:
 * - Self-referencing redirects
 * - Direct and indirect redirect loops (cycles)
 * - Duplicate active source origin + path prefix rules
 * - Non-cyclic target-matches-active-source chain warnings
 */
export function detectConflicts(sites: RedirectSite[]): ConflictDetectionResult {
  const conflicts: ConflictInfo[] = [];
  const blockedSiteIds = new Set<string>();
  const nodes: NormalizedSiteNode[] = [];
  const seenSiteIds = new Set<string>();

  for (let i = 0; i < sites.length; i++) {
    const site = sites[i];
    if (!site) continue;

    const validation = validateSite(site);
    const source = parseBaseUrl(site.sourceBaseUrl);
    const target = parseBaseUrl(site.targetBaseUrl);
    const prefix = validateAndNormalizePathPrefix(site.matchPathPrefix);

    if (!source.ok || !target.ok || !prefix.ok) {
      blockedSiteIds.add(site.id);
      continue;
    }

    if (source.value.origin === target.value.origin) {
      blockedSiteIds.add(site.id);
      conflicts.push({
        code: 'SELF_REDIRECT',
        message: `Site "${site.name}" redirects "${source.value.origin}" to itself.`,
        siteIds: [site.id],
      });
      continue;
    }

    if (!validation.valid) {
      blockedSiteIds.add(site.id);
      continue;
    }

    if (seenSiteIds.has(site.id)) {
      blockedSiteIds.add(site.id);
      continue;
    }
    seenSiteIds.add(site.id);

    const normalizedPrefix = normalizePrefix(prefix.value);
    nodes.push({
      key: `${site.id}#${i}`,
      site,
      sourceOrigin: source.value.origin,
      targetOrigin: target.value.origin,
      pathPrefix: normalizedPrefix || undefined,
      priority: priorityForNormalizedPrefix(normalizedPrefix),
    });
  }

  // Detect duplicate active source + normalized pathPrefix combinations
  // ("/" and undefined match identically and compile to priority 1)
  const seenSourceKeys = new Map<string, NormalizedSiteNode>();
  for (const node of nodes) {
    const key = `${node.sourceOrigin}|${node.pathPrefix ?? ''}`;
    const existing = seenSourceKeys.get(key);
    if (existing) {
      blockedSiteIds.add(node.site.id);
      conflicts.push({
        code: 'DUPLICATE_SOURCE',
        message: `Site "${node.site.name}" duplicates the active source rule of "${existing.site.name}" (${node.sourceOrigin}${node.pathPrefix ?? ''}).`,
        siteIds: [existing.site.id, node.site.id],
      });
    } else {
      seenSourceKeys.set(key, node);
    }
  }

  const activeNodes = nodes.filter((n) => !blockedSiteIds.has(n.site.id));
  const nodesBySourceOrigin = new Map<string, NormalizedSiteNode[]>();
  for (const node of activeNodes) {
    const list = nodesBySourceOrigin.get(node.sourceOrigin) ?? [];
    list.push(node);
    nodesBySourceOrigin.set(node.sourceOrigin, list);
  }

  // Build directed graph: A -> B if A's targetOrigin matches B's sourceOrigin,
  // their path prefixes can overlap, and no higher-priority rule on B's origin
  // strictly shadows B for every path redirected by A.
  const adjacency = new Map<string, NormalizedSiteNode[]>();
  for (const nodeA of activeNodes) {
    const candidateTargets = nodesBySourceOrigin.get(nodeA.targetOrigin) ?? [];
    const edges: NormalizedSiteNode[] = [];
    for (const nodeB of candidateTargets) {
      if (nodeA.key === nodeB.key) continue;
      if (!prefixesCanOverlap(nodeA.pathPrefix, nodeB.pathPrefix)) continue;

      const isShadowed =
        nodeA.pathPrefix !== undefined &&
        candidateTargets.some(
          (other) =>
            other.key !== nodeB.key &&
            other.priority > nodeB.priority &&
            prefixCovers(other.pathPrefix, nodeA.pathPrefix),
        );
      if (isShadowed) continue;

      edges.push(nodeB);
    }
    adjacency.set(nodeA.key, edges);
  }

  // Detect all nodes participating in any directed cycle using Tarjan's SCC algorithm
  const indexMap = new Map<string, number>();
  const lowLinkMap = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  let currentIndex = 0;

  const sccsInCycle: string[][] = [];

  const strongConnect = (nodeKey: string) => {
    indexMap.set(nodeKey, currentIndex);
    lowLinkMap.set(nodeKey, currentIndex);
    currentIndex++;
    stack.push(nodeKey);
    onStack.add(nodeKey);

    const neighbors = adjacency.get(nodeKey) ?? [];
    for (const neighbor of neighbors) {
      const neighborKey = neighbor.key;
      if (!indexMap.has(neighborKey)) {
        strongConnect(neighborKey);
        const nodeLow = lowLinkMap.get(nodeKey) ?? 0;
        const neighborLow = lowLinkMap.get(neighborKey) ?? 0;
        lowLinkMap.set(nodeKey, Math.min(nodeLow, neighborLow));
      } else if (onStack.has(neighborKey)) {
        const nodeLow = lowLinkMap.get(nodeKey) ?? 0;
        const neighborIdx = indexMap.get(neighborKey) ?? 0;
        lowLinkMap.set(nodeKey, Math.min(nodeLow, neighborIdx));
      }
    }

    if (lowLinkMap.get(nodeKey) === indexMap.get(nodeKey)) {
      const component: string[] = [];
      while (stack.length > 0) {
        const w = stack.pop();
        if (w === undefined) break;
        onStack.delete(w);
        component.push(w);
        if (w === nodeKey) break;
      }
      if (component.length > 1) {
        sccsInCycle.push(component);
      }
    }
  };

  for (const node of activeNodes) {
    if (!indexMap.has(node.key)) {
      strongConnect(node.key);
    }
  }

  const nodeByKey = new Map(activeNodes.map((n) => [n.key, n]));
  const loopSiteIds = new Set<string>();

  for (const scc of sccsInCycle) {
    const siteIds = scc
      .map((k) => nodeByKey.get(k)?.site.id)
      .filter((id): id is string => id !== undefined);
    for (const id of siteIds) {
      blockedSiteIds.add(id);
      loopSiteIds.add(id);
    }
    const names = scc
      .map((k) => `"${nodeByKey.get(k)?.site.name ?? k}"`)
      .join(' ↔ ');
    conflicts.push({
      code: 'REDIRECT_LOOP',
      message: `Redirect loop detected between ${names}. These rules are blocked to prevent an infinite redirect cycle.`,
      siteIds,
    });
  }

  // Emit non-cyclic chain warnings when a target origin matches another active source
  for (const nodeA of activeNodes) {
    if (loopSiteIds.has(nodeA.site.id)) continue;
    const neighbors = adjacency.get(nodeA.key) ?? [];
    for (const nodeB of neighbors) {
      if (loopSiteIds.has(nodeB.site.id)) continue;
      conflicts.push({
        code: 'CHAIN_WARNING',
        message: `Target of "${nodeA.site.name}" (${nodeA.targetOrigin}) matches active source "${nodeB.site.name}" (${nodeB.sourceOrigin}), creating a chained redirect.`,
        siteIds: [nodeA.site.id, nodeB.site.id],
      });
    }
  }

  return { conflicts, blockedSiteIds };
}

/**
 * Indexes conflict banners by affected active site ID.
 * For DUPLICATE_SOURCE, siteIds[0] is the kept active primary rule and siteIds[1+] are blocked duplicates.
 */
export function indexConflictsBySiteId(
  activeSiteIds: ReadonlySet<string>,
  conflicts: readonly ConflictInfo[],
): Map<string, ConflictInfo[]> {
  const map = new Map<string, ConflictInfo[]>();
  for (const conflict of conflicts) {
    const targetIds =
      conflict.code === 'DUPLICATE_SOURCE' ? conflict.siteIds.slice(1) : conflict.siteIds;
    for (const id of targetIds) {
      if (!activeSiteIds.has(id)) continue;
      const list = map.get(id) ?? [];
      list.push(conflict);
      map.set(id, list);
    }
  }
  return map;
}
