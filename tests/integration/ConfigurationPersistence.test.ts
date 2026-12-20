import { describe, expect, it } from 'vitest';
import { ConfigurationService } from '@/src/application/ConfigurationService';
import { createQueryMapping } from '@/src/domain/models/defaults';
import {
  ChromeStorageRepository,
  STORAGE_KEYS,
} from '@/src/infrastructure/storage/ChromeStorageRepository';
import { InMemoryStorageArea } from './ChromeMocks';

describe('ConfigurationService & ChromeStorageRepository Integration', () => {
  it('initializes empty storage, avoids redundant writes, and performs full CRUD', async () => {
    const storageArea = new InMemoryStorageArea();
    const repo = new ChromeStorageRepository(storageArea);
    const service = new ConfigurationService(repo);

    const init = await service.initializeIfEmpty();
    expect(init.recoveredFromError).toBe(false);
    expect(init.configuration.groups).toEqual([]);
    const writesAfterInit = storageArea.setCallCount;

    // Saving identical configuration should not trigger an extra storage write
    await service.save(init.configuration);
    expect(storageArea.setCallCount).toBe(writesAfterInit);

    const { group } = await service.createGroup({ name: 'Enterprise' });
    const { category } = await service.createCategory(group.id, { name: 'DEV' });
    const { site } = await service.saveSite(group.id, category.id, {
      id: 'site-1',
      name: 'Portal',
      enabled: true,
      sourceBaseUrl: 'https://portal-dev.example.com:443/',
      targetBaseUrl: 'http://localhost:8081/',
      matchPathPrefix: '/portal/',
      queryMappings: [createQueryMapping('env', 'local')],
      queryRemovals: ['debug'],
    });

    expect(site.sourceBaseUrl).toBe('https://portal-dev.example.com');
    expect(site.targetBaseUrl).toBe('http://localhost:8081');
    expect(site.matchPathPrefix).toBe('/portal');

    const loaded = await service.load();
    expect(loaded.configuration.groups).toHaveLength(1);
    expect(loaded.configuration.groups[0]?.categories[0]?.sites[0]?.id).toBe('site-1');

    // Export and import round-trip
    const exportedJson = service.exportToJson(loaded.configuration);
    const importCheck = service.parseAndValidateImport(exportedJson);
    expect(importCheck.valid).toBe(true);
    expect(importCheck.configuration).toEqual(loaded.configuration);

    // Reject invalid JSON import
    const badImport = service.parseAndValidateImport('{bad json');
    expect(badImport.valid).toBe(false);

    // Delete site -> category -> group
    await service.deleteSite(group.id, category.id, site.id);
    await service.deleteCategory(group.id, category.id);
    const afterDelete = await service.deleteGroup(group.id);
    expect(afterDelete.groups).toHaveLength(0);
  });

  it('recovers safely from corrupted storage and preserves backup without silently overwriting raw config', async () => {
    const storageArea = new InMemoryStorageArea();
    const corruptedPayload = { schemaVersion: 1, groups: 'corrupted-not-array' };
    await storageArea.set({ [STORAGE_KEYS.CONFIGURATION]: corruptedPayload });

    const repo = new ChromeStorageRepository(storageArea);
    const loaded = await repo.load();

    expect(loaded.recoveredFromError).toBe(true);
    expect(loaded.rawBackup).toEqual(corruptedPayload);

    const backup = await repo.getCorruptedBackup();
    expect(backup?.data).toEqual(corruptedPayload);
    // Original corrupted entry remains intact until user saves a new configuration
    expect(await repo.getRaw()).toEqual(corruptedPayload);
  });
});
