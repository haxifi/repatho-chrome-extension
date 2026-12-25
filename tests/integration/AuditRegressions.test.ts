import { describe, expect, it } from 'vitest';
import {
  ChromeStorageRepository,
  STORAGE_KEYS,
} from '@/src/infrastructure/storage/ChromeStorageRepository';
import { ConfigurationService } from '@/src/application/ConfigurationService';
import { PermissionService, hasMatchingGrantedOrigin } from '@/src/application/PermissionService';
import { RedirectService } from '@/src/application/RedirectService';
import { DynamicRulesManager } from '@/src/infrastructure/chrome/DynamicRulesManager';
import { buildExactOriginRegexFilter } from '@/src/domain/RuleCompiler';
import { isAuthorizedExtensionSender } from '@/src/shared/messages';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
} from '@/src/domain/models/defaults';
import {
  InMemoryStorageArea,
  MockDeclarativeNetRequestApi,
  MockPermissionsApi,
} from './ChromeMocks';

function buildFixture() {
  const storage = new InMemoryStorageArea();
  const repo = new ChromeStorageRepository(storage);
  const configService = new ConfigurationService(repo);
  const permissions = new MockPermissionsApi();
  const permService = new PermissionService(permissions);
  const dnr = new MockDeclarativeNetRequestApi();
  const rulesManager = new DynamicRulesManager(repo, permService, dnr);
  const redirectService = new RedirectService(configService, rulesManager, permService);
  return { storage, repo, configService, permissions, permService, dnr, rulesManager, redirectService };
}

describe('Audit Regression Integration Tests', () => {
  it('persists legacy v0 -> v1 migration on first load', async () => {
    const { storage, repo } = buildFixture();
    await storage.set({
      [STORAGE_KEYS.CONFIGURATION]: {
        settings: { enabled: true },
        groups: [
          {
            name: 'Legacy',
            categories: [
              {
                name: 'DEV',
                sites: [
                  {
                    name: 'App',
                    sourceBaseUrl: 'https://legacy.example.com',
                    targetBaseUrl: 'http://localhost:8080',
                  },
                ],
              },
            ],
          },
        ],
      },
    });

    const loadResult = await repo.load();
    expect(loadResult.migratedFromVersion).toBe(0);
    expect(loadResult.configuration.schemaVersion).toBe(1);

    const persisted = storage.store.get(STORAGE_KEYS.CONFIGURATION) as Record<string, unknown>;
    expect(persisted.schemaVersion).toBe(1);
  });

  it('preserves corrupted legacy backup on invalid schema instead of silently overwriting', async () => {
    const { storage, repo } = buildFixture();
    await storage.set({
      [STORAGE_KEYS.CONFIGURATION]: {
        settings: { enabled: true },
        corruptFlag: true,
      },
    });

    const loadResult = await repo.load();
    expect(loadResult.recoveredFromError).toBe(true);
    const backup = await repo.getCorruptedBackup();
    expect(backup).not.toBeNull();
    expect((backup?.data as Record<string, unknown>).corruptFlag).toBe(true);
  });

  it('serializes concurrent ConfigurationService mutations without lost updates', async () => {
    const { configService } = buildFixture();
    await configService.initializeIfEmpty();

    await Promise.all([
      configService.createGroup({ name: 'Group A' }),
      configService.createGroup({ name: 'Group B' }),
      configService.createGroup({ name: 'Group C' }),
    ]);

    const { configuration } = await configService.load();
    expect(configuration.groups.map((g) => g.name).sort()).toEqual([
      'Group A',
      'Group B',
      'Group C',
    ]);
  });

  it('batches permission lookup with wildcard http://*/* matching and skips unsupported regex filters', async () => {
    const { configService, permissions, dnr, rulesManager, redirectService } = buildFixture();
    const cfg = createDefaultConfiguration();
    const site1 = createEmptySite({
      id: 'site-1',
      name: 'Valid Wildcard Site',
      sourceBaseUrl: 'http://dev.example.com',
      targetBaseUrl: 'http://localhost:3000',
    });
    const site2 = createEmptySite({
      id: 'site-2',
      name: 'Unsupported Regex Site',
      sourceBaseUrl: 'http://heavy.example.com',
      targetBaseUrl: 'http://localhost:3001',
    });
    cfg.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [createEmptyCategory({ id: 'c1', name: 'C1', sites: [site1, site2] })],
      }),
    );
    await configService.save(cfg);

    await permissions.request({ origins: ['http://*/*'] });
    expect(hasMatchingGrantedOrigin('http://dev.example.com', ['http://*/*'])).toBe(true);
    expect(hasMatchingGrantedOrigin('https://dev.example.com', ['http://*/*'])).toBe(false);

    // Mark site2 regexFilter as unsupported by Chrome RE2
    dnr.unsupportedRegexes.add(buildExactOriginRegexFilter('http://heavy.example.com'));

    const syncRes = await rulesManager.sync(cfg);
    expect(permissions.getAllCallCount).toBe(1);
    expect(syncRes.appliedRuleCount).toBe(1);
    expect(syncRes.errors.some((e) => e.includes('Unsupported Regex Site'))).toBe(true);

    // Shuffled property insertion order on existing Chrome rule still counts as idempotent (0 updates)
    const activeBeforeShuffle = structuredClone(dnr.rules[0]!);
    dnr.rules = [
      {
        condition: { ...activeBeforeShuffle.condition },
        action: { ...activeBeforeShuffle.action },
        priority: activeBeforeShuffle.priority,
        id: activeBeforeShuffle.id,
      },
    ];
    const updateCallsBeforeSecondSync = dnr.updateCallCount;
    const secondSync = await rulesManager.sync({
      ...cfg,
      groups: [
        {
          ...cfg.groups[0]!,
          categories: [
            {
              ...cfg.groups[0]!.categories[0]!,
              sites: [site1],
            },
          ],
        },
      ],
    });
    expect(secondSync.appliedRuleCount).toBe(1);
    expect(dnr.updateCallCount).toBe(updateCallsBeforeSecondSync);

    // Calling getDiagnostics() without lastSyncResult must be read-only (zero updateDynamicRules calls)
    const callsBeforeDiag = dnr.updateCallCount;
    const diag = await redirectService.getDiagnostics();
    expect(dnr.updateCallCount).toBe(callsBeforeDiag);
    expect(diag.activeRuleCount).toBe(1);
  });

  it('recovers cleanly from DNR update failures without orphaning pre-tracked rule IDs', async () => {
    const { configService, repo, permissions, dnr, rulesManager } = buildFixture();
    await permissions.request({ origins: ['https://a.example.com/*'] });

    const cfg = createDefaultConfiguration();
    cfg.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [
              createEmptySite({
                id: 'site-a',
                name: 'Site A',
                sourceBaseUrl: 'https://a.example.com',
                targetBaseUrl: 'http://localhost:8080',
              }),
            ],
          }),
        ],
      }),
    );
    await configService.save(cfg);

    dnr.failNextUpdateWith = new Error('Transient DNR failure');
    const failedRes = await rulesManager.sync(cfg);
    expect(failedRes.errors).toHaveLength(1);
    expect(dnr.rules).toHaveLength(0);
    // Desired ID was pre-recorded before updateDynamicRules
    expect((await repo.getManagedRuleIds()).length).toBeGreaterThan(0);

    // Recovery sync succeeds cleanly
    const recoveredRes = await rulesManager.sync(cfg);
    expect(recoveredRes.errors).toHaveLength(0);
    expect(recoveredRes.appliedRuleCount).toBe(1);
  });

  it('evaluates simulateUrl with DNR priority order before disabled/blocked fallbacks', async () => {
    const { permissions, redirectService } = buildFixture();
    await permissions.request({ origins: ['https://app.example.com/*'] });

    const cfg = createDefaultConfiguration();
    const disabledSpecific = createEmptySite({
      id: 'disabled-specific',
      name: 'Disabled Specific',
      enabled: false,
      sourceBaseUrl: 'https://app.example.com',
      targetBaseUrl: 'http://localhost:9000',
      matchPathPrefix: '/app/admin',
    });
    const activeBroad = createEmptySite({
      id: 'active-broad',
      name: 'Active Broad',
      enabled: true,
      sourceBaseUrl: 'https://app.example.com',
      targetBaseUrl: 'http://localhost:3000',
      matchPathPrefix: '/app',
    });
    cfg.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [disabledSpecific, activeBroad],
          }),
        ],
      }),
    );

    const sim = await redirectService.simulateUrl(cfg, 'https://app.example.com/app/admin');
    expect(sim.matchedSiteId).toBe('active-broad');
    expect(sim.transformResult.transformedUrl).toBe('http://localhost:3000/app/admin');
  });

  it('authorizes open-in-tab extension pages while rejecting external or web-origin senders', () => {
    const extId = 'abcdefghijklmnop';
    const baseUrl = `chrome-extension://${extId}/`;

    expect(
      isAuthorizedExtensionSender(
        {
          id: extId,
          tab: { id: 12 },
          url: `${baseUrl}options.html`,
          origin: `chrome-extension://${extId}`,
        },
        extId,
        baseUrl,
      ),
    ).toBe(true);

    expect(
      isAuthorizedExtensionSender(
        {
          id: extId,
          url: `${baseUrl}popup.html`,
          origin: `chrome-extension://${extId}`,
        },
        extId,
        baseUrl,
      ),
    ).toBe(true);

    expect(
      isAuthorizedExtensionSender(
        {
          id: extId,
          tab: { id: 99 },
          url: 'https://evil.example.com/app',
          origin: 'https://evil.example.com',
        },
        extId,
        baseUrl,
      ),
    ).toBe(false);

    expect(
      isAuthorizedExtensionSender({ id: extId, tab: { id: 99 } }, extId, baseUrl),
    ).toBe(false);

    expect(
      isAuthorizedExtensionSender(
        {
          id: 'other-ext-id',
          url: 'chrome-extension://other-ext-id/options.html',
          origin: 'chrome-extension://other-ext-id',
        },
        extId,
        baseUrl,
      ),
    ).toBe(false);
  });

  it('waits for in-flight DNR sync before computing diagnostics so UI never sees transient 0 active rules', async () => {
    const { storage, repo, configService, permissions, permService } = buildFixture();
    await permissions.request({ origins: ['http://localhost/*'] });

    const cfg = createDefaultConfiguration();
    cfg.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [
              createEmptySite({
                id: 'site-sync-race',
                name: 'Sync Race Site',
                sourceBaseUrl: 'http://localhost:8080',
                targetBaseUrl: 'http://127.0.0.1:8081',
              }),
            ],
          }),
        ],
      }),
    );
    await configService.save(cfg);

    let releaseUpdate!: () => void;
    const updateStarted = new Promise<void>((resolve) => {
      releaseUpdate = resolve;
    });
    const innerDnr = new MockDeclarativeNetRequestApi();
    const gatedDnr: MockDeclarativeNetRequestApi = Object.assign(innerDnr, {
      async updateDynamicRules(options: chrome.declarativeNetRequest.UpdateRuleOptions) {
        await updateStarted;
        await MockDeclarativeNetRequestApi.prototype.updateDynamicRules.call(innerDnr, options);
      },
    });
    void storage;
    const rulesManager = new DynamicRulesManager(repo, permService, gatedDnr);
    const redirectService = new RedirectService(configService, rulesManager, permService);

    const syncPromise = rulesManager.sync(cfg);
    const diagPromise = redirectService.getDiagnostics();

    releaseUpdate();
    const [syncResult, diag] = await Promise.all([syncPromise, diagPromise]);
    expect(syncResult.appliedRuleCount).toBe(1);
    expect(diag.activeRuleCount).toBe(1);
  });

  it('preserves accurate existing managed rule count when rule limit is exceeded', async () => {
    const { configService, permissions, dnr, rulesManager } = buildFixture();
    await permissions.request({ origins: ['https://a.example.com/*', 'https://b.example.com/*'] });

    const cfg = createDefaultConfiguration();
    cfg.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [
              createEmptySite({
                id: 'site-1',
                name: 'Site 1',
                sourceBaseUrl: 'https://a.example.com',
                targetBaseUrl: 'http://localhost:8080',
              }),
            ],
          }),
        ],
      }),
    );
    await configService.save(cfg);

    const initialSync = await rulesManager.sync(cfg);
    expect(initialSync.appliedRuleCount).toBe(1);

    // Add a second site and lower the regex rule limit below desired count
    cfg.groups[0]!.categories[0]!.sites.push(
      createEmptySite({
        id: 'site-2',
        name: 'Site 2',
        sourceBaseUrl: 'https://b.example.com',
        targetBaseUrl: 'http://localhost:8081',
      }),
    );
    dnr.MAX_NUMBER_OF_REGEX_RULES = 1;

    const limitedSync = await rulesManager.sync(cfg);
    expect(limitedSync.errors[0]).toContain('exceeds Chrome regex rule limit');
    // Existing single rule remains active in Chrome and must be reported accurately
    expect(limitedSync.appliedRuleCount).toBe(1);
    expect(dnr.rules).toHaveLength(1);
  });
});
