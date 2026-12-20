import type {
  RedirectCategory,
  RedirectConfiguration,
  RedirectGroup,
  RedirectSite,
} from '../domain/models/types';
import type { EffectiveSiteEntry } from '../domain/interfaces';
import {
  getEffectiveActiveSites as domainGetEffectiveActiveSites,
  getSiteDisabledReason as domainGetSiteDisabledReason,
  isCategoryEffectivelyEnabled as domainIsCategoryEffectivelyEnabled,
  isSiteEffectivelyEnabled as domainIsSiteEffectivelyEnabled,
  listSitesWithEffectiveState as domainListSitesWithEffectiveState,
  setCategoryEnabled as domainSetCategoryEnabled,
  setGroupEnabled as domainSetGroupEnabled,
  setSiteEnabled as domainSetSiteEnabled,
} from '../domain/Hierarchy';

export class HierarchyService {
  isCategoryEffectivelyEnabled(
    config: Pick<RedirectConfiguration, 'settings'>,
    group: Pick<RedirectGroup, 'enabled'>,
    category: Pick<RedirectCategory, 'enabled'>,
  ): boolean {
    return domainIsCategoryEffectivelyEnabled(config, group, category);
  }

  isSiteEffectivelyEnabled(
    config: Pick<RedirectConfiguration, 'settings'>,
    group: Pick<RedirectGroup, 'enabled'>,
    category: Pick<RedirectCategory, 'enabled'>,
    site: Pick<RedirectSite, 'enabled'>,
  ): boolean {
    return domainIsSiteEffectivelyEnabled(config, group, category, site);
  }

  getSiteDisabledReason(
    config: Pick<RedirectConfiguration, 'settings'>,
    group: Pick<RedirectGroup, 'enabled'>,
    category: Pick<RedirectCategory, 'enabled'>,
    site: Pick<RedirectSite, 'enabled'>,
  ): 'extension' | 'group' | 'category' | 'site' | null {
    return domainGetSiteDisabledReason(config, group, category, site);
  }

  listSitesWithEffectiveState(config: RedirectConfiguration): EffectiveSiteEntry[] {
    return domainListSitesWithEffectiveState(config);
  }

  getEffectiveActiveSites(config: RedirectConfiguration): RedirectSite[] {
    return domainGetEffectiveActiveSites(config);
  }

  setGroupEnabled(
    config: RedirectConfiguration,
    groupId: string,
    enabled: boolean,
  ): RedirectConfiguration {
    return domainSetGroupEnabled(config, groupId, enabled);
  }

  setCategoryEnabled(
    config: RedirectConfiguration,
    groupId: string,
    categoryId: string,
    enabled: boolean,
  ): RedirectConfiguration {
    return domainSetCategoryEnabled(config, groupId, categoryId, enabled);
  }

  setSiteEnabled(
    config: RedirectConfiguration,
    groupId: string,
    categoryId: string,
    siteId: string,
    enabled: boolean,
  ): RedirectConfiguration {
    return domainSetSiteEnabled(config, groupId, categoryId, siteId, enabled);
  }
}
