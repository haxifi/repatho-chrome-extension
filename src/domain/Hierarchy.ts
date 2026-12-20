import type {
  RedirectCategory,
  RedirectConfiguration,
  RedirectGroup,
  RedirectSite,
} from './models/types';
import type { EffectiveSiteEntry } from './interfaces';

/**
 * Computes whether a category is effectively enabled without mutating stored child states.
 */
export function isCategoryEffectivelyEnabled(
  config: Pick<RedirectConfiguration, 'settings'>,
  group: Pick<RedirectGroup, 'enabled'>,
  category: Pick<RedirectCategory, 'enabled'>,
): boolean {
  return config.settings.enabled && group.enabled && category.enabled;
}

/**
 * Computes whether a site is effectively enabled:
 * group.enabled && category.enabled && site.enabled && extension.enabled
 */
export function isSiteEffectivelyEnabled(
  config: Pick<RedirectConfiguration, 'settings'>,
  group: Pick<RedirectGroup, 'enabled'>,
  category: Pick<RedirectCategory, 'enabled'>,
  site: Pick<RedirectSite, 'enabled'>,
): boolean {
  return (
    config.settings.enabled &&
    group.enabled &&
    category.enabled &&
    site.enabled
  );
}

/**
 * Determines which level is disabling a site, ordered from highest parent to site.
 */
export function getSiteDisabledReason(
  config: Pick<RedirectConfiguration, 'settings'>,
  group: Pick<RedirectGroup, 'enabled'>,
  category: Pick<RedirectCategory, 'enabled'>,
  site: Pick<RedirectSite, 'enabled'>,
): 'extension' | 'group' | 'category' | 'site' | null {
  if (!config.settings.enabled) return 'extension';
  if (!group.enabled) return 'group';
  if (!category.enabled) return 'category';
  if (!site.enabled) return 'site';
  return null;
}

/**
 * Returns all sites in deterministic sortOrder along with their effective activation state.
 */
export function listSitesWithEffectiveState(
  config: RedirectConfiguration,
): EffectiveSiteEntry[] {
  const entries: EffectiveSiteEntry[] = [];
  const sortedGroups = [...config.groups].sort((a, b) => a.sortOrder - b.sortOrder);

  for (const group of sortedGroups) {
    const sortedCategories = [...group.categories].sort(
      (a, b) => a.sortOrder - b.sortOrder,
    );
    for (const category of sortedCategories) {
      const sortedSites = [...category.sites].sort(
        (a, b) => a.sortOrder - b.sortOrder,
      );
      for (const site of sortedSites) {
        const disabledBy = getSiteDisabledReason(config, group, category, site);
        entries.push({
          group,
          category,
          site,
          effectiveEnabled: disabledBy === null,
          disabledBy,
        });
      }
    }
  }

  return entries;
}

/**
 * Returns only sites whose effective state is enabled.
 */
export function getEffectiveActiveSites(config: RedirectConfiguration): RedirectSite[] {
  return listSitesWithEffectiveState(config)
    .filter((entry) => entry.effectiveEnabled)
    .map((entry) => entry.site);
}

/**
 * Returns a new configuration with the group's own enabled flag updated.
 * Child category and site enabled flags are preserved verbatim.
 */
export function setGroupEnabled(
  config: RedirectConfiguration,
  groupId: string,
  enabled: boolean,
): RedirectConfiguration {
  return {
    ...config,
    groups: config.groups.map((group) =>
      group.id === groupId ? { ...group, enabled } : group,
    ),
  };
}

/**
 * Returns a new configuration with the category's own enabled flag updated.
 * Child site enabled flags are preserved verbatim.
 */
export function setCategoryEnabled(
  config: RedirectConfiguration,
  groupId: string,
  categoryId: string,
  enabled: boolean,
): RedirectConfiguration {
  return {
    ...config,
    groups: config.groups.map((group) =>
      group.id === groupId
        ? {
            ...group,
            categories: group.categories.map((cat) =>
              cat.id === categoryId ? { ...cat, enabled } : cat,
            ),
          }
        : group,
    ),
  };
}

/**
 * Returns a new configuration with the site's own enabled flag updated.
 */
export function setSiteEnabled(
  config: RedirectConfiguration,
  groupId: string,
  categoryId: string,
  siteId: string,
  enabled: boolean,
): RedirectConfiguration {
  return {
    ...config,
    groups: config.groups.map((group) =>
      group.id === groupId
        ? {
            ...group,
            categories: group.categories.map((cat) =>
              cat.id === categoryId
                ? {
                    ...cat,
                    sites: cat.sites.map((site) =>
                      site.id === siteId ? { ...site, enabled } : site,
                    ),
                  }
                : cat,
            ),
          }
        : group,
    ),
  };
}
