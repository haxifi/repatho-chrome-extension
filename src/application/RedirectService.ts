import type { RedirectConfiguration } from '../domain/models/types';
import type {
  ConflictInfo,
  EffectiveSiteEntry,
  PermissionChecker,
  RuleSyncResult,
  StorageLoadResult,
  UrlTransformResult,
} from '../domain/interfaces';
import { detectConflicts } from '../domain/ConflictDetector';
import { listSitesWithEffectiveState } from '../domain/Hierarchy';
import { computeRulePriority, RuleCompiler } from '../domain/RuleCompiler';
import { transformUrl } from '../domain/UrlTransformer';
import type { DynamicRulesManager } from '../infrastructure/chrome/DynamicRulesManager';
import type { ConfigurationService } from './ConfigurationService';
import { hasMatchingGrantedOrigin } from './PermissionService';

export interface RedirectDiagnostics {
  globalEnabled: boolean;
  totalGroups: number;
  totalCategories: number;
  totalSites: number;
  effectivelyEnabledSiteCount: number;
  activeRuleCount: number;
  skippedNoPermissionSiteIds: string[];
  conflicts: RuleSyncResult['conflicts'];
  errors: string[];
  recoveredFromCorruptedStorage: boolean;
  storageRecoveryError?: string;
}

export interface TestUrlMatchResult {
  matchedSiteId?: string;
  matchedSiteName?: string;
  effectiveEnabled?: boolean;
  disabledBy?: 'extension' | 'group' | 'category' | 'site' | null;
  hasPermission?: boolean;
  blockedByConflict?: ConflictInfo;
  transformResult: UrlTransformResult;
}

export class RedirectService {
  private readonly configService: ConfigurationService;
  private readonly rulesManager: DynamicRulesManager;
  private readonly permissionChecker: PermissionChecker;
  private readonly compiler = new RuleCompiler();

  constructor(
    configService: ConfigurationService,
    rulesManager: DynamicRulesManager,
    permissionChecker: PermissionChecker,
  ) {
    this.configService = configService;
    this.rulesManager = rulesManager;
    this.permissionChecker = permissionChecker;
  }

  async initialize(): Promise<{ loadResult: StorageLoadResult; syncResult: RuleSyncResult }> {
    const loadResult = await this.configService.initializeIfEmpty();
    const syncResult = await this.rulesManager.sync(loadResult.configuration);
    return { loadResult, syncResult };
  }

  async syncFromStorage(): Promise<{
    configuration: RedirectConfiguration;
    loadResult: StorageLoadResult;
    syncResult: RuleSyncResult;
  }> {
    const loadResult = await this.configService.load();
    const syncResult = await this.rulesManager.sync(loadResult.configuration);
    return {
      configuration: loadResult.configuration,
      loadResult,
      syncResult,
    };
  }

  async syncConfiguration(config: RedirectConfiguration): Promise<RuleSyncResult> {
    return this.rulesManager.sync(config);
  }

  /**
   * Computes read-only diagnostics from stored configuration, active Chrome DNR rules,
   * and current host permissions without triggering redundant DNR writes.
   */
  async getDiagnostics(lastSyncResult?: RuleSyncResult): Promise<RedirectDiagnostics> {
    const loadResult = await this.configService.load();
    const config = loadResult.configuration;
    const allSites = listSitesWithEffectiveState(config);
    const compilation = this.compiler.compileConfiguration(config);

    let totalCategories = 0;
    for (const group of config.groups) {
      totalCategories += group.categories.length;
    }

    const errors = [...(lastSyncResult?.errors ?? [])];
    let skippedNoPermissionSiteIds: string[];
    let activeRuleCount: number;

    if (lastSyncResult) {
      skippedNoPermissionSiteIds = lastSyncResult.skippedNoPermissionSiteIds;
      activeRuleCount = lastSyncResult.appliedRuleCount;
    } else {
      skippedNoPermissionSiteIds = [];
      let grantedSet: Set<string> | null = null;
      if (this.permissionChecker.getGrantedOrigins) {
        try {
          grantedSet = new Set(await this.permissionChecker.getGrantedOrigins());
        } catch {
          grantedSet = null;
        }
      }

      for (const compiledRule of compilation.rules) {
        const hasPerm = grantedSet
          ? hasMatchingGrantedOrigin(compiledRule.sourceOrigin, grantedSet)
          : await this.permissionChecker.hasOriginPermission(compiledRule.sourceOrigin).catch(() => false);
        if (!hasPerm) {
          skippedNoPermissionSiteIds.push(compiledRule.siteId);
        }
      }

      try {
        const activeRules = await this.rulesManager.getActiveManagedRules();
        activeRuleCount = activeRules.length;
      } catch (err) {
        activeRuleCount = 0;
        errors.push(
          `Failed to inspect Chrome dynamic rules: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    return {
      globalEnabled: config.settings.enabled,
      totalGroups: config.groups.length,
      totalCategories,
      totalSites: allSites.length,
      effectivelyEnabledSiteCount: allSites.filter((s) => s.effectiveEnabled).length,
      activeRuleCount,
      skippedNoPermissionSiteIds,
      conflicts: lastSyncResult?.conflicts ?? compilation.conflicts,
      errors,
      recoveredFromCorruptedStorage: loadResult.recoveredFromError,
      ...(loadResult.errorMessage ? { storageRecoveryError: loadResult.errorMessage } : {}),
    };
  }

  async simulateUrl(
    config: RedirectConfiguration,
    rawUrl: string,
  ): Promise<TestUrlMatchResult> {
    const entries = listSitesWithEffectiveState(config);
    const effectiveActiveSites = entries.filter((e) => e.effectiveEnabled).map((e) => e.site);
    const conflictDetection = detectConflicts(effectiveActiveSites);

    const compareByDnrPriority = (a: EffectiveSiteEntry, b: EffectiveSiteEntry) => {
      const priorityDiff =
        computeRulePriority(b.site.matchPathPrefix) - computeRulePriority(a.site.matchPathPrefix);
      if (priorityDiff !== 0) return priorityDiff;
      return (b.site.matchPathPrefix?.length ?? 0) - (a.site.matchPathPrefix?.length ?? 0);
    };

    const activeNonBlocked = entries
      .filter((e) => e.effectiveEnabled && !conflictDetection.blockedSiteIds.has(e.site.id))
      .sort(compareByDnrPriority);

    const fallbackEntries = entries
      .filter((e) => !e.effectiveEnabled || conflictDetection.blockedSiteIds.has(e.site.id))
      .sort((a, b) => {
        if (a.effectiveEnabled !== b.effectiveEnabled) {
          return Number(b.effectiveEnabled) - Number(a.effectiveEnabled);
        }
        return compareByDnrPriority(a, b);
      });

    for (const entry of [...activeNonBlocked, ...fallbackEntries]) {
      const transformResult = transformUrl(entry.site, rawUrl);
      if (transformResult.matched) {
        const hasPermission = await this.permissionChecker
          .hasOriginPermission(entry.site.sourceBaseUrl)
          .catch(() => false);
        const blockingConflict =
          entry.effectiveEnabled && conflictDetection.blockedSiteIds.has(entry.site.id)
            ? conflictDetection.conflicts.find(
                (c) => c.code !== 'CHAIN_WARNING' && c.siteIds.includes(entry.site.id),
              )
            : undefined;
        return {
          matchedSiteId: entry.site.id,
          matchedSiteName: entry.site.name,
          effectiveEnabled: entry.effectiveEnabled,
          disabledBy: entry.disabledBy,
          hasPermission,
          ...(blockingConflict ? { blockedByConflict: blockingConflict } : {}),
          transformResult,
        };
      }
    }

    return {
      transformResult: {
        matched: false,
        redirected: false,
        originalUrl: rawUrl,
      },
    };
  }
}
