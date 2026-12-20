import { describe, expect, it } from 'vitest';
import { HierarchyService } from '@/src/application/HierarchyService';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
} from '@/src/domain/models/defaults';

describe('HierarchyService', () => {
  const service = new HierarchyService();

  it('computes effective activation across extension, group, category, and site without mutating child flags', () => {
    let config = createDefaultConfiguration();
    const siteOn = createEmptySite({
      id: 'site-on',
      name: 'Site On',
      enabled: true,
      sourceBaseUrl: 'https://a.example.com',
      targetBaseUrl: 'http://localhost:8080',
    });
    const siteOff = createEmptySite({
      id: 'site-off',
      name: 'Site Off',
      enabled: false,
      sourceBaseUrl: 'https://b.example.com',
      targetBaseUrl: 'http://localhost:8081',
    });
    const category = createEmptyCategory({
      id: 'cat-1',
      name: 'DEV',
      enabled: true,
      sites: [siteOn, siteOff],
    });
    const group = createEmptyGroup({
      id: 'grp-1',
      name: 'Workspace',
      enabled: true,
      categories: [category],
    });
    config.groups.push(group);

    // Initially only site-on is effectively active
    expect(service.getEffectiveActiveSites(config).map((s) => s.id)).toEqual(['site-on']);

    // Disable group -> effective active sites empty, child flags remain intact
    config = service.setGroupEnabled(config, 'grp-1', false);
    expect(service.getEffectiveActiveSites(config)).toHaveLength(0);
    expect(config.groups[0]?.categories[0]?.enabled).toBe(true);
    expect(config.groups[0]?.categories[0]?.sites[0]?.enabled).toBe(true);
    expect(config.groups[0]?.categories[0]?.sites[1]?.enabled).toBe(false);

    // Re-enable group -> site-on recovers, site-off stays disabled
    config = service.setGroupEnabled(config, 'grp-1', true);
    expect(service.getEffectiveActiveSites(config).map((s) => s.id)).toEqual(['site-on']);

    // Disable extension globally
    config = { ...config, settings: { ...config.settings, enabled: false } };
    const states = service.listSitesWithEffectiveState(config);
    expect(states[0]?.effectiveEnabled).toBe(false);
    expect(states[0]?.disabledBy).toBe('extension');
  });
});
