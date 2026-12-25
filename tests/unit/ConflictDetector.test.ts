import { describe, expect, it } from 'vitest';
import { detectConflicts, indexConflictsBySiteId } from '@/src/domain/ConflictDetector';
import { createEmptySite } from '@/src/domain/models/defaults';

describe('ConflictDetector', () => {
  it('detects direct 2-node redirect cycles and blocks both rules', () => {
    const siteA = createEmptySite({
      id: 'site-a',
      name: 'A to B',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
    });
    const siteB = createEmptySite({
      id: 'site-b',
      name: 'B to A',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://a.example.com',
    });

    const result = detectConflicts([siteA, siteB]);
    expect(result.blockedSiteIds.has('site-a')).toBe(true);
    expect(result.blockedSiteIds.has('site-b')).toBe(true);
    expect(result.conflicts.some((c) => c.code === 'REDIRECT_LOOP')).toBe(true);
  });

  it('detects indirect 3-node redirect cycles', () => {
    const siteA = createEmptySite({
      id: 'site-a',
      name: 'A',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
    });
    const siteB = createEmptySite({
      id: 'site-b',
      name: 'B',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://c.example.com',
    });
    const siteC = createEmptySite({
      id: 'site-c',
      name: 'C',
      sourceBaseUrl: 'https://c.example.com',
      targetBaseUrl: 'https://a.example.com',
    });

    const result = detectConflicts([siteA, siteB, siteC]);
    expect(result.blockedSiteIds.size).toBe(3);
    expect(result.conflicts.some((c) => c.code === 'REDIRECT_LOOP')).toBe(true);
  });

  it('does not report a loop when path prefixes are disjoint', () => {
    const siteA = createEmptySite({
      id: 'site-a',
      name: 'A /app',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
      matchPathPrefix: '/app',
    });
    const siteB = createEmptySite({
      id: 'site-b',
      name: 'B /admin',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://a.example.com',
      matchPathPrefix: '/admin',
    });

    const result = detectConflicts([siteA, siteB]);
    expect(result.blockedSiteIds.size).toBe(0);
    expect(result.conflicts).toHaveLength(0);
  });

  it('emits chain warning for non-cyclic chains and blocks duplicate source rules', () => {
    const siteA = createEmptySite({
      id: 'site-a',
      name: 'A',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
    });
    const siteB = createEmptySite({
      id: 'site-b',
      name: 'B',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'http://localhost:8080',
    });
    const dupA = createEmptySite({
      id: 'site-dup',
      name: 'Dup A',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'http://localhost:9090',
    });

    const result = detectConflicts([siteA, siteB, dupA]);
    expect(result.blockedSiteIds.has('site-dup')).toBe(true);
    expect(result.blockedSiteIds.has('site-a')).toBe(false);
    expect(result.conflicts.some((c) => c.code === 'DUPLICATE_SOURCE')).toBe(true);
    expect(result.conflicts.some((c) => c.code === 'CHAIN_WARNING')).toBe(true);
  });

  it('treats root "/" and omitted matchPathPrefix as duplicate source rules', () => {
    const siteNoPrefix = createEmptySite({
      id: 'site-root-none',
      name: 'No Prefix',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'http://localhost:8080',
    });
    const siteSlashPrefix = createEmptySite({
      id: 'site-root-slash',
      name: 'Root Slash',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'http://localhost:9090',
      matchPathPrefix: '/',
    });

    const result = detectConflicts([siteNoPrefix, siteSlashPrefix]);
    expect(result.blockedSiteIds.has('site-root-slash')).toBe(true);
    expect(result.conflicts.some((c) => c.code === 'DUPLICATE_SOURCE')).toBe(true);

    const indexed = indexConflictsBySiteId(
      new Set(['site-root-none', 'site-root-slash']),
      result.conflicts,
    );
    expect(indexed.has('site-root-none')).toBe(false);
    expect(indexed.get('site-root-slash')?.some((c) => c.code === 'DUPLICATE_SOURCE')).toBe(true);
  });

  it('blocks self-redirecting rules even when supplied with default port differences', () => {
    const selfSite = createEmptySite({
      id: 'self-1',
      name: 'Self Redirect',
      sourceBaseUrl: 'https://app.example.com:443',
      targetBaseUrl: 'https://app.example.com',
    });

    const result = detectConflicts([selfSite]);
    expect(result.blockedSiteIds.has('self-1')).toBe(true);
    expect(result.conflicts.some((c) => c.code === 'SELF_REDIRECT')).toBe(true);
  });
});
