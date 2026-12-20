import { describe, expect, it } from 'vitest';
import {
  migrateAndValidateConfiguration,
  prepareConfigurationForExport,
  runMigrationSteps,
} from '@/src/domain/ConfigurationMigrator';
import { CURRENT_SCHEMA_VERSION } from '@/src/domain/models/types';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
} from '@/src/domain/models/defaults';

describe('ConfigurationMigrator', () => {
  it('creates default configuration when storage is empty', () => {
    const result = migrateAndValidateConfiguration(undefined);
    expect(result.recoveredFromError).toBe(false);
    expect(result.configuration.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.configuration.groups).toEqual([]);
  });

  it('migrates legacy v0 configuration without schemaVersion and strips runtime ruleId fields', () => {
    const legacy = {
      groups: [
        {
          id: 'g-1',
          name: 'Legacy Group',
          categories: [
            {
              id: 'c-1',
              name: 'DEV',
              sites: [
                {
                  id: 's-1',
                  name: 'App',
                  sourceBaseUrl: 'https://dev.example.com',
                  targetBaseUrl: 'http://localhost:8080',
                  ruleId: 999,
                },
              ],
            },
          ],
        },
      ],
    };

    const result = migrateAndValidateConfiguration(legacy);
    expect(result.recoveredFromError).toBe(false);
    expect(result.migratedFromVersion).toBe(0);
    expect(result.configuration.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    const site = result.configuration.groups[0]?.categories[0]?.sites[0] as unknown as Record<
      string,
      unknown
    >;
    expect(site.ruleId).toBeUndefined();
  });

  it('recovers safely from corrupted or unsupported future configuration while preserving rawBackup', () => {
    const corrupted = { schemaVersion: 999, groups: 'invalid' };
    const result = migrateAndValidateConfiguration(corrupted);

    expect(result.recoveredFromError).toBe(true);
    expect(result.rawBackup).toEqual(corrupted);
    expect(result.configuration.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(result.errorMessage).toContain('newer than supported');
  });

  it('exports clean configuration without active Chrome rule IDs', () => {
    const config = createDefaultConfiguration();
    config.groups.push(
      createEmptyGroup({
        id: 'g1',
        name: 'G1',
        categories: [
          createEmptyCategory({
            id: 'c1',
            name: 'C1',
            sites: [
              createEmptySite({
                id: 's1',
                name: 'S1',
                sourceBaseUrl: 'https://a.example.com',
                targetBaseUrl: 'http://localhost:8080',
              }),
            ],
          }),
        ],
      }),
    );

    const exported = prepareConfigurationForExport(config);
    expect(exported.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(JSON.stringify(exported)).not.toContain('ruleId');
  });

  it('executes sequential multi-step schema migrations and reports missing steps', () => {
    const initial = { schemaVersion: 1, groups: [], settings: { enabled: true, showNotifications: true } };
    const registry = {
      1: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 2, v2Flag: true }),
      2: (d: Record<string, unknown>) => ({ ...d, schemaVersion: 3, v3Flag: true }),
    };

    const ok = runMigrationSteps(initial, 1, 3, registry);
    expect(ok).toEqual({
      ok: true,
      data: { schemaVersion: 3, groups: [], settings: { enabled: true, showNotifications: true }, v2Flag: true, v3Flag: true },
    });

    const missing = runMigrationSteps(initial, 1, 4, registry);
    expect(missing).toEqual({
      ok: false,
      error: 'Missing migration step from schemaVersion 3 to 4.',
    });
  });
});
