import { describe, expect, it } from 'vitest';
import { validateSite } from '@/src/domain/UrlValidator';
import { migrateAndValidateConfiguration } from '@/src/domain/ConfigurationMigrator';
import { detectConflicts } from '@/src/domain/ConflictDetector';
import { canonicalJsonStringify, isPlainObject } from '@/src/domain/utils';
import { createEmptySite } from '@/src/domain/models/defaults';

describe('Audit Regression Unit Tests', () => {
  it('rejects non-ASCII characters in matchPathPrefix', () => {
    const site = createEmptySite({
      name: 'Unicode Prefix',
      sourceBaseUrl: 'https://example.com',
      targetBaseUrl: 'http://localhost:3000',
      matchPathPrefix: '/café',
    });

    const validation = validateSite(site);
    expect(validation.valid).toBe(false);
    expect(validation.issues.some((i) => i.code === 'PATH_PREFIX_NON_ASCII')).toBe(true);
  });

  it('rejects corrupted unversioned configuration payloads instead of silently coercing them', () => {
    const noGroups = migrateAndValidateConfiguration({
      settings: { enabled: true },
      corruptPayload: true,
    });
    expect(noGroups.recoveredFromError).toBe(true);
    expect(noGroups.rawBackup).toBeDefined();

    const badSettings = migrateAndValidateConfiguration({
      settings: 'invalid',
      groups: [],
    });
    expect(badSettings.recoveredFromError).toBe(true);
    expect(badSettings.errorMessage).toContain('settings');

    const badNestedArray = migrateAndValidateConfiguration({
      groups: [{ name: 'G1', categories: 'not-an-array' }],
    });
    expect(badNestedArray.recoveredFromError).toBe(true);
    expect(badNestedArray.validationIssues?.length).toBeGreaterThan(0);
  });

  it('does not falsely flag priority-shadowed prefixes as redirect loops', () => {
    const specificAdmin = createEmptySite({
      id: 'specific-admin',
      name: 'Admin Override',
      sourceBaseUrl: 'https://target.local:8080',
      targetBaseUrl: 'https://staging.local:9000',
      matchPathPrefix: '/app/admin',
    });
    const broadReturn = createEmptySite({
      id: 'broad-return',
      name: 'General Return',
      sourceBaseUrl: 'https://staging.local:9000',
      targetBaseUrl: 'https://target.local:8080',
      matchPathPrefix: '/other',
    });

    const res = detectConflicts([specificAdmin, broadReturn]);
    expect(res.conflicts.some((c) => c.code === 'REDIRECT_LOOP')).toBe(false);

    // Higher-priority specific rule intercepts `/app/admin` -> staging -> NOT back into broad `/app`
    const shadowedA = createEmptySite({
      id: 'a',
      name: 'A Specific',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
      matchPathPrefix: '/app/admin',
    });
    const fallbackShadowed = createEmptySite({
      id: 'b-other',
      name: 'B Other',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://c.example.com',
      matchPathPrefix: '/app',
    });
    const bBackToA = createEmptySite({
      id: 'b-back',
      name: 'B Back to A',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://a.example.com',
      matchPathPrefix: '/app',
    });

    // Since /app/admin on a.example.com shadows /app on a.example.com with higher priority?
    // Wait: /app on b.example.com -> /app on a.example.com still hits a.example.com/app (not /app/admin),
    // whereas /app on c.example.com does NOT redirect back to a.
    const cycleRes = detectConflicts([shadowedA, bBackToA]);
    expect(cycleRes.conflicts.some((c) => c.code === 'REDIRECT_LOOP')).toBe(true);

    // Now shadow `a.example.com`'s `/app` with a higher-priority `/app`? No, higher priority `/app` on a -> c,
    // while `b-back` only matches `/app/admin` -> hitting `a.example.com/app/admin` which shadows `a`'s `/app`:
    const aGeneral = createEmptySite({
      id: 'a-gen',
      name: 'A General',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
      matchPathPrefix: '/app',
    });
    const aSpecificOverride = createEmptySite({
      id: 'a-spec',
      name: 'A Specific Safe',
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://c.example.com',
      matchPathPrefix: '/app/safe',
    });
    const bOnlySafe = createEmptySite({
      id: 'b-safe',
      name: 'B Only Safe',
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://a.example.com',
      matchPathPrefix: '/app/safe',
    });
    // b -> a works on /app/safe, which on `a` matches higher-priority `a-spec` (/app/safe -> c),
    // NOT `a-gen` (/app -> b), so b -> a-gen is shadowed and not a loop!
    const shadowedCycleRes = detectConflicts([aGeneral, aSpecificOverride, bOnlySafe]);
    expect(shadowedCycleRes.conflicts.some((c) => c.code === 'REDIRECT_LOOP')).toBe(false);
    expect(shadowedCycleRes.blockedSiteIds.size).toBe(0);
    expect(fallbackShadowed.enabled).toBe(true);
  });

  it('produces identical canonical JSON regardless of object property order', () => {
    const a = { z: 1, nested: { b: true, a: [3, { y: 2, x: 1 }] } };
    const b = { nested: { a: [3, { x: 1, y: 2 }], b: true }, z: 1 };
    expect(canonicalJsonStringify(a)).toBe(canonicalJsonStringify(b));
    expect(isPlainObject(Object.create(null))).toBe(true);
    expect(isPlainObject(new Date())).toBe(false);
    expect(isPlainObject({})).toBe(true);
  });

  it('rejects backslashes in matchPathPrefix to prevent silently non-matching DNR rules', () => {
    const site = createEmptySite({
      name: 'Backslash Prefix',
      sourceBaseUrl: 'https://example.com',
      targetBaseUrl: 'http://localhost:3000',
      matchPathPrefix: '/app\\admin',
    });

    const validation = validateSite(site);
    expect(validation.valid).toBe(false);
    expect(validation.issues.some((i) => i.code === 'PATH_PREFIX_BACKSLASH')).toBe(true);
  });
});
