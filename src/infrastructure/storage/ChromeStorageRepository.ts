import type { RedirectConfiguration } from '../../domain/models/types';
import type { StorageLoadResult, StorageRepository } from '../../domain/interfaces';
import { migrateAndValidateConfiguration } from '../../domain/ConfigurationMigrator';
import { assertValidConfiguration } from '../../domain/UrlValidator';
import { canonicalJsonStringify, isPlainObject } from '../../domain/utils';

export const STORAGE_KEYS = {
  CONFIGURATION: 'urm_config',
  CORRUPTED_BACKUP: 'urm_corrupted_backup',
  MANAGED_RULE_IDS: 'urm_managed_rule_ids',
  THEME: 'urm_theme',
} as const;

export interface ChromeStorageAreaLike {
  get(keys?: string | string[] | Record<string, unknown> | null): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove?(keys: string | string[]): Promise<void>;
}

export class ChromeStorageRepository implements StorageRepository {
  private readonly storage: ChromeStorageAreaLike;

  constructor(storage?: ChromeStorageAreaLike) {
    this.storage = storage ?? chrome.storage.local;
  }

  async getRaw(): Promise<unknown> {
    const result = await this.storage.get(STORAGE_KEYS.CONFIGURATION);
    return result[STORAGE_KEYS.CONFIGURATION];
  }

  async saveBackup(rawData: unknown): Promise<void> {
    const existing = await this.getCorruptedBackup();
    if (existing && canonicalJsonStringify(existing.data) === canonicalJsonStringify(rawData)) {
      return;
    }

    await this.storage.set({
      [STORAGE_KEYS.CORRUPTED_BACKUP]: {
        savedAt: new Date().toISOString(),
        data: rawData,
      },
    });
  }

  async getCorruptedBackup(): Promise<{ savedAt: string; data: unknown } | null> {
    const result = await this.storage.get(STORAGE_KEYS.CORRUPTED_BACKUP);
    const value = result[STORAGE_KEYS.CORRUPTED_BACKUP];
    if (
      isPlainObject(value) &&
      typeof value.savedAt === 'string' &&
      'data' in value
    ) {
      return { savedAt: value.savedAt, data: value.data };
    }
    return null;
  }

  async clearCorruptedBackup(): Promise<void> {
    if (this.storage.remove) {
      await this.storage.remove(STORAGE_KEYS.CORRUPTED_BACKUP);
    }
  }

  async load(): Promise<StorageLoadResult> {
    const raw = await this.getRaw();
    const loadResult = migrateAndValidateConfiguration(raw);

    if (loadResult.recoveredFromError && loadResult.rawBackup !== undefined) {
      // Preserve corrupted data safely in backup without overwriting urm_config automatically
      await this.saveBackup(loadResult.rawBackup);
    } else if (
      !loadResult.recoveredFromError &&
      raw !== undefined &&
      loadResult.migratedFromVersion !== undefined
    ) {
      await this.save(loadResult.configuration);
    }

    return loadResult;
  }

  async save(config: RedirectConfiguration): Promise<void> {
    const validated = assertValidConfiguration(config);
    const canonicalIncoming = canonicalJsonStringify(validated);

    const existing = await this.getRaw();
    if (existing !== undefined && canonicalJsonStringify(existing) === canonicalIncoming) {
      return;
    }

    const serialized = JSON.stringify(validated);
    await this.storage.set({
      [STORAGE_KEYS.CONFIGURATION]: JSON.parse(serialized) as RedirectConfiguration,
    });
  }

  async getManagedRuleIds(): Promise<number[]> {
    const result = await this.storage.get(STORAGE_KEYS.MANAGED_RULE_IDS);
    const ids = result[STORAGE_KEYS.MANAGED_RULE_IDS];
    if (!Array.isArray(ids)) return [];
    return ids.filter((id): id is number => typeof id === 'number' && Number.isInteger(id));
  }

  async setManagedRuleIds(ruleIds: number[]): Promise<void> {
    const uniqueSorted = Array.from(new Set(ruleIds)).sort((a, b) => a - b);
    await this.storage.set({
      [STORAGE_KEYS.MANAGED_RULE_IDS]: uniqueSorted,
    });
  }
}
