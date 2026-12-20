import { describe, expect, it } from 'vitest';
import { ConfigurationService } from '@/src/application/ConfigurationService';
import { PermissionService } from '@/src/application/PermissionService';
import { RedirectService } from '@/src/application/RedirectService';
import { createQueryMapping } from '@/src/domain/models/defaults';
import { DynamicRulesManager } from '@/src/infrastructure/chrome/DynamicRulesManager';
import { ChromeStorageRepository } from '@/src/infrastructure/storage/ChromeStorageRepository';
import {
  InMemoryStorageArea,
  MockDeclarativeNetRequestApi,
  MockPermissionsApi,
} from './ChromeMocks';

describe('DynamicRulesManager & RedirectService Integration', () => {
  function createHarness() {
    const storageArea = new InMemoryStorageArea();
    const repo = new ChromeStorageRepository(storageArea);
    const configService = new ConfigurationService(repo);
    const permissionsApi = new MockPermissionsApi();
    const permissionService = new PermissionService(permissionsApi);
    const dnrApi = new MockDeclarativeNetRequestApi();
    const rulesManager = new DynamicRulesManager(repo, permissionService, dnrApi);
    const redirectService = new RedirectService(
      configService,
      rulesManager,
      permissionService,
    );
    return {
      configService,
      permissionsApi,
      permissionService,
      dnrApi,
      rulesManager,
      redirectService,
    };
  }

  it('respects permission gating, performs idempotent sync, and never removes unrelated DNR rules', async () => {
    const {
      configService,
      permissionsApi,
      permissionService,
      dnrApi,
      redirectService,
    } = createHarness();

    // Pre-existing unrelated rule (e.g. from another feature/component)
    dnrApi.rules.push({
      id: 999_999_999,
      priority: 1,
      action: { type: 'allow' as chrome.declarativeNetRequest.RuleActionType },
      condition: { urlFilter: 'unrelated.example.org' },
    });

    await configService.initializeIfEmpty();
    const { group } = await configService.createGroup({ name: 'Work' });
    const { category } = await configService.createCategory(group.id, { name: 'DEV' });
    await configService.saveSite(group.id, category.id, {
      id: 'site-a',
      name: 'App A',
      enabled: true,
      sourceBaseUrl: 'https://dev.example.com:8443',
      targetBaseUrl: 'http://localhost:8081',
      matchPathPrefix: '/app',
      queryMappings: [createQueryMapping('env', 'local')],
      queryRemovals: ['utm_source'],
    });

    // Permission NOT granted yet -> rule must NOT be activated
    const syncNoPerm = await redirectService.syncFromStorage();
    expect(syncNoPerm.syncResult.appliedRuleCount).toBe(0);
    expect(syncNoPerm.syncResult.skippedNoPermissionSiteIds).toEqual(['site-a']);
    expect(dnrApi.rules.map((r) => r.id)).toEqual([999_999_999]);

    // Permission denied simulation
    permissionsApi.nextRequestDecision = false;
    const denied = await permissionService.requestOriginPermission(
      'https://dev.example.com:8443',
    );
    expect(denied).toBe(false);
    expect((await redirectService.syncFromStorage()).syncResult.appliedRuleCount).toBe(0);

    // Grant permission (note port stripped in Chrome pattern)
    permissionsApi.nextRequestDecision = true;
    const granted = await permissionService.requestOriginPermission(
      'https://dev.example.com:8443',
    );
    expect(granted).toBe(true);
    expect(permissionsApi.grantedOrigins.has('https://dev.example.com/*')).toBe(true);

    // Sync now activates the rule
    const syncGranted = await redirectService.syncFromStorage();
    expect(syncGranted.syncResult.appliedRuleCount).toBe(1);
    expect(syncGranted.syncResult.addedRuleIds).toHaveLength(1);
    expect(dnrApi.rules.some((r) => r.id === 999_999_999)).toBe(true);

    // Second sync with identical state is idempotent (no updateDynamicRules call)
    const callsBefore = dnrApi.updateCallCount;
    const syncAgain = await redirectService.syncFromStorage();
    expect(syncAgain.syncResult.addedRuleIds).toHaveLength(0);
    expect(syncAgain.syncResult.removedRuleIds).toHaveLength(0);
    expect(dnrApi.updateCallCount).toBe(callsBefore);

    // Disable group -> removes managed rule while preserving unrelated rule
    await configService.updateGroup(group.id, { enabled: false });
    const syncDisabled = await redirectService.syncFromStorage();
    expect(syncDisabled.syncResult.appliedRuleCount).toBe(0);
    expect(syncDisabled.syncResult.removedRuleIds).toHaveLength(1);
    expect(dnrApi.rules.map((r) => r.id)).toEqual([999_999_999]);

    // Re-enable group -> child site recovers and rule is restored
    await configService.updateGroup(group.id, { enabled: true });
    const syncReEnabled = await redirectService.syncFromStorage();
    expect(syncReEnabled.syncResult.appliedRuleCount).toBe(1);

    // Revoke host permission -> rule is removed immediately upon sync
    await permissionService.removeOriginPattern('https://dev.example.com/*');
    const syncRevoked = await redirectService.syncFromStorage();
    expect(syncRevoked.syncResult.appliedRuleCount).toBe(0);
    expect(syncRevoked.syncResult.skippedNoPermissionSiteIds).toEqual(['site-a']);
  });

  it('handles DNR API errors safely, enforces rule limits, and serializes concurrent syncs', async () => {
    const {
      configService,
      permissionsApi,
      dnrApi,
      rulesManager,
    } = createHarness();

    permissionsApi.grantedOrigins.add('https://dev.example.com/*');
    await configService.initializeIfEmpty();
    const { group } = await configService.createGroup({ name: 'Work' });
    const { category } = await configService.createCategory(group.id, { name: 'DEV' });
    const { configuration } = await configService.saveSite(group.id, category.id, {
      id: 'site-1',
      name: 'Site 1',
      enabled: true,
      sourceBaseUrl: 'https://dev.example.com',
      targetBaseUrl: 'http://localhost:8080',
      queryMappings: [],
      queryRemovals: [],
    });

    // Simulate DNR error
    dnrApi.failNextUpdateWith = new Error('Simulated DNR quota failure');
    const failedSync = await rulesManager.sync(configuration);
    expect(failedSync.errors).toHaveLength(1);
    expect(failedSync.errors[0]).toContain('Simulated DNR quota failure');

    // Enforce regex rule limit
    dnrApi.MAX_NUMBER_OF_REGEX_RULES = 0;
    const limitSync = await rulesManager.sync(configuration);
    expect(limitSync.errors[0]).toContain('exceeds Chrome regex rule limit');
    dnrApi.MAX_NUMBER_OF_REGEX_RULES = 1000;

    // Concurrent sync serialization: second call turns off global enabled
    const disabledConfig = {
      ...configuration,
      settings: { ...configuration.settings, enabled: false },
    };
    const [r1, r2] = await Promise.all([
      rulesManager.sync(configuration),
      rulesManager.sync(disabledConfig),
    ]);
    expect(r1.appliedRuleCount).toBe(1);
    expect(r2.appliedRuleCount).toBe(0);
    expect(dnrApi.rules).toHaveLength(0);
  });

  it('surfaces conflict blocks in RedirectService.simulateUrl and handles DNR read failures cleanly', async () => {
    const {
      configService,
      permissionsApi,
      dnrApi,
      rulesManager,
      redirectService,
    } = createHarness();

    permissionsApi.grantedOrigins.add('https://a.example.com/*');
    permissionsApi.grantedOrigins.add('https://b.example.com/*');
    await configService.initializeIfEmpty();
    const { group } = await configService.createGroup({ name: 'LoopGroup' });
    const { category } = await configService.createCategory(group.id, { name: 'DEV' });

    await configService.saveSite(group.id, category.id, {
      id: 'loop-a',
      name: 'Loop A',
      enabled: true,
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'https://b.example.com',
      queryMappings: [],
      queryRemovals: [],
    });
    const { configuration } = await configService.saveSite(group.id, category.id, {
      id: 'loop-b',
      name: 'Loop B',
      enabled: true,
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'https://a.example.com',
      queryMappings: [],
      queryRemovals: [],
    });

    const sim = await redirectService.simulateUrl(configuration, 'https://a.example.com/app');
    expect(sim.transformResult.matched).toBe(true);
    expect(sim.effectiveEnabled).toBe(true);
    expect(sim.blockedByConflict?.code).toBe('REDIRECT_LOOP');

    // Simulate getDynamicRules throwing unexpectedly
    dnrApi.getDynamicRules = async () => {
      throw new Error('DNR inspection failure');
    };
    const readFail = await rulesManager.sync(configuration);
    expect(readFail.errors[0]).toContain('DNR inspection failure');
  });
});
