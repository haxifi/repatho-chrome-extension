import type { RedirectConfiguration } from '../../domain/models/types';
import type {
  CompiledDnrRule,
  PermissionChecker,
  RuleSyncResult,
} from '../../domain/interfaces';
import { RuleCompiler } from '../../domain/RuleCompiler';
import { canonicalJsonStringify } from '../../domain/utils';
import { hasMatchingGrantedOrigin } from '../../application/PermissionService';
import type { ChromeStorageRepository } from '../storage/ChromeStorageRepository';

export interface DeclarativeNetRequestApiLike {
  getDynamicRules(filter?: chrome.declarativeNetRequest.GetRulesFilter): Promise<chrome.declarativeNetRequest.Rule[]>;
  updateDynamicRules(options: chrome.declarativeNetRequest.UpdateRuleOptions): Promise<void>;
  isRegexSupported?(regexOptions: chrome.declarativeNetRequest.RegexOptions): Promise<chrome.declarativeNetRequest.IsRegexSupportedResult>;
  MAX_NUMBER_OF_DYNAMIC_RULES?: number;
  MAX_NUMBER_OF_REGEX_RULES?: number;
}

function toChromeDnrRule(rule: CompiledDnrRule): chrome.declarativeNetRequest.Rule {
  const { queryTransform, ...baseTransform } = rule.action.redirect.transform;

  const transform: chrome.declarativeNetRequest.URLTransform = {
    scheme: baseTransform.scheme,
    host: baseTransform.host,
    port: baseTransform.port,
    ...(queryTransform
      ? {
          queryTransform: {
            ...(queryTransform.addOrReplaceParams
              ? {
                  addOrReplaceParams: queryTransform.addOrReplaceParams.map((p) => ({
                    key: p.key,
                    value: p.value,
                    replaceOnly: p.replaceOnly,
                  })),
                }
              : {}),
            ...(queryTransform.removeParams
              ? { removeParams: [...queryTransform.removeParams] }
              : {}),
          },
        }
      : {}),
  };

  return {
    id: rule.id,
    priority: rule.priority,
    action: {
      type: 'redirect' as chrome.declarativeNetRequest.RuleActionType,
      redirect: {
        transform,
      },
    },
    condition: {
      regexFilter: rule.condition.regexFilter,
      isUrlFilterCaseSensitive: rule.condition.isUrlFilterCaseSensitive,
      resourceTypes: ['main_frame' as chrome.declarativeNetRequest.ResourceType],
    },
  };
}

function canonicalRuleKey(rule: chrome.declarativeNetRequest.Rule): string {
  return canonicalJsonStringify({
    id: rule.id,
    priority: rule.priority,
    action: rule.action,
    condition: rule.condition,
  });
}

export class DynamicRulesManager {
  private readonly compiler = new RuleCompiler();
  private readonly dnr: DeclarativeNetRequestApiLike;
  private readonly storageRepo: ChromeStorageRepository;
  private readonly permissionChecker: PermissionChecker;
  private syncQueue: Promise<RuleSyncResult> = Promise.resolve({
    appliedRuleCount: 0,
    addedRuleIds: [],
    removedRuleIds: [],
    skippedNoPermissionSiteIds: [],
    conflicts: [],
    errors: [],
  });

  constructor(
    storageRepo: ChromeStorageRepository,
    permissionChecker: PermissionChecker,
    dnr?: DeclarativeNetRequestApiLike,
  ) {
    this.storageRepo = storageRepo;
    this.permissionChecker = permissionChecker;
    this.dnr = dnr ?? chrome.declarativeNetRequest;
  }

  /**
   * Synchronizes Chrome dynamic rules with the given configuration.
   * Calls are serialized so concurrent updates never interleave or race.
   */
  sync(config: RedirectConfiguration): Promise<RuleSyncResult> {
    const next = this.syncQueue.then(
      () => this.executeSync(config),
      () => this.executeSync(config),
    );
    this.syncQueue = next;
    return next;
  }

  async getActiveManagedRules(): Promise<chrome.declarativeNetRequest.Rule[]> {
    // Wait for any in-flight syncs on this instance before inspecting DNR state.
    let settledQueue: Promise<RuleSyncResult>;
    do {
      settledQueue = this.syncQueue;
      await settledQueue.catch(() => undefined);
    } while (this.syncQueue !== settledQueue);

    const [existingRules, managedIds] = await Promise.all([
      this.dnr.getDynamicRules(),
      this.storageRepo.getManagedRuleIds(),
    ]);
    const managedSet = new Set(managedIds);
    return existingRules.filter((rule) => managedSet.has(rule.id));
  }

  private async resolveGrantedOriginSet(): Promise<Set<string> | null> {
    if (!this.permissionChecker.getGrantedOrigins) return null;
    try {
      const origins = await this.permissionChecker.getGrantedOrigins();
      return new Set(origins);
    } catch {
      return null;
    }
  }

  private async executeSync(config: RedirectConfiguration): Promise<RuleSyncResult> {
    const compilation = this.compiler.compileConfiguration(config);
    const errors: string[] = [];
    const skippedNoPermissionSiteIds: string[] = [];

    const grantedOriginSet = await this.resolveGrantedOriginSet();
    const permittedByOrigin: CompiledDnrRule[] = [];

    for (const compiledRule of compilation.rules) {
      let hasPermission: boolean;
      if (grantedOriginSet) {
        hasPermission = hasMatchingGrantedOrigin(compiledRule.sourceOrigin, grantedOriginSet);
      } else {
        try {
          hasPermission = await this.permissionChecker.hasOriginPermission(
            compiledRule.sourceOrigin,
          );
        } catch (err) {
          errors.push(
            `Failed to verify host permission for "${compiledRule.siteName}": ${err instanceof Error ? err.message : String(err)}`,
          );
          skippedNoPermissionSiteIds.push(compiledRule.siteId);
          continue;
        }
      }

      if (!hasPermission) {
        skippedNoPermissionSiteIds.push(compiledRule.siteId);
        continue;
      }

      permittedByOrigin.push(compiledRule);
    }

    const permittedRules: CompiledDnrRule[] = [];
    const checkRegexSupported = this.dnr.isRegexSupported?.bind(this.dnr);
    if (checkRegexSupported && permittedByOrigin.length > 0) {
      const regexChecks = await Promise.all(
        permittedByOrigin.map(async (compiledRule) => {
          try {
            const check = await checkRegexSupported({
              regex: compiledRule.condition.regexFilter,
              isCaseSensitive: compiledRule.condition.isUrlFilterCaseSensitive,
              requireCapturing: false,
            });
            return { compiledRule, ok: check.isSupported, reason: check.reason };
          } catch (err) {
            return {
              compiledRule,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        }),
      );

      for (const res of regexChecks) {
        if ('error' in res && res.error !== undefined) {
          errors.push(
            `Failed to validate regex for "${res.compiledRule.siteName}": ${res.error}`,
          );
        } else if (!res.ok) {
          errors.push(
            `Regex filter for "${res.compiledRule.siteName}" is not supported by Chrome DNR: ${res.reason ?? 'unknown'}`,
          );
        } else {
          permittedRules.push(res.compiledRule);
        }
      }
    } else {
      permittedRules.push(...permittedByOrigin);
    }

    const maxDynamicRules = this.dnr.MAX_NUMBER_OF_DYNAMIC_RULES ?? 5000;
    const maxRegexRules = this.dnr.MAX_NUMBER_OF_REGEX_RULES ?? 1000;

    let existingRules: chrome.declarativeNetRequest.Rule[];
    let trackedManagedIds: number[];
    try {
      [existingRules, trackedManagedIds] = await Promise.all([
        this.dnr.getDynamicRules(),
        this.storageRepo.getManagedRuleIds(),
      ]);
    } catch (err) {
      errors.push(
        `Failed to inspect Chrome dynamic rules: ${err instanceof Error ? err.message : String(err)}`,
      );
      return {
        appliedRuleCount: 0,
        addedRuleIds: [],
        removedRuleIds: [],
        skippedNoPermissionSiteIds,
        conflicts: compilation.conflicts,
        errors,
      };
    }

    const trackedSet = new Set(trackedManagedIds);
    const desiredChromeRules = permittedRules.map(toChromeDnrRule);
    const desiredById = new Map(desiredChromeRules.map((r) => [r.id, r]));
    const desiredIdSet = new Set(desiredChromeRules.map((r) => r.id));
    // Only manage rules tracked by this extension or matching compiled deterministic IDs.
    const existingManagedRules = existingRules.filter(
      (r) => trackedSet.has(r.id) || desiredIdSet.has(r.id),
    );
    const existingById = new Map(existingManagedRules.map((r) => [r.id, r]));

    if (permittedRules.length > maxDynamicRules) {
      errors.push(
        `Compiled rule count (${permittedRules.length}) exceeds Chrome dynamic rule limit (${maxDynamicRules}).`,
      );
      return {
        appliedRuleCount: existingManagedRules.length,
        addedRuleIds: [],
        removedRuleIds: [],
        skippedNoPermissionSiteIds,
        conflicts: compilation.conflicts,
        errors,
      };
    }

    if (permittedRules.length > maxRegexRules) {
      errors.push(
        `Compiled regex rule count (${permittedRules.length}) exceeds Chrome regex rule limit (${maxRegexRules}).`,
      );
      return {
        appliedRuleCount: existingManagedRules.length,
        addedRuleIds: [],
        removedRuleIds: [],
        skippedNoPermissionSiteIds,
        conflicts: compilation.conflicts,
        errors,
      };
    }

    const removeRuleIds: number[] = [];
    const addRules: chrome.declarativeNetRequest.Rule[] = [];

    for (const existing of existingManagedRules) {
      const desired = desiredById.get(existing.id);
      if (!desired || canonicalRuleKey(existing) !== canonicalRuleKey(desired)) {
        removeRuleIds.push(existing.id);
      }
    }

    for (const desired of desiredChromeRules) {
      const existing = existingById.get(desired.id);
      if (!existing || canonicalRuleKey(existing) !== canonicalRuleKey(desired)) {
        addRules.push(desired);
      }
    }

    const desiredIds = desiredChromeRules.map((r) => r.id);

    if (removeRuleIds.length > 0 || addRules.length > 0) {
      // Pre-record union of tracked and incoming IDs so an unexpected SW termination
      // during updateDynamicRules never strands unremovable orphan rules.
      if (addRules.length > 0) {
        try {
          await this.storageRepo.setManagedRuleIds([...trackedManagedIds, ...desiredIds]);
        } catch (err) {
          errors.push(
            `Failed to pre-register managed rule IDs: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      try {
        await this.dnr.updateDynamicRules({
          removeRuleIds,
          addRules,
        });
      } catch (err) {
        errors.push(
          `Failed to update Chrome dynamic rules: ${err instanceof Error ? err.message : String(err)}`,
        );
        return {
          appliedRuleCount: existingManagedRules.length,
          addedRuleIds: [],
          removedRuleIds: [],
          skippedNoPermissionSiteIds,
          conflicts: compilation.conflicts,
          errors,
        };
      }

      try {
        await this.storageRepo.setManagedRuleIds(desiredIds);
      } catch (err) {
        errors.push(
          `Failed to persist managed rule IDs: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    } else {
      // Ensure tracked IDs stay aligned if storage drifted
      if (
        trackedManagedIds.length !== desiredIds.length ||
        desiredIds.some((id) => !trackedSet.has(id))
      ) {
        try {
          await this.storageRepo.setManagedRuleIds(desiredIds);
        } catch (err) {
          errors.push(
            `Failed to persist managed rule IDs: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }
    }

    return {
      appliedRuleCount: desiredChromeRules.length,
      addedRuleIds: addRules.map((r) => r.id),
      removedRuleIds: removeRuleIds,
      skippedNoPermissionSiteIds,
      conflicts: compilation.conflicts,
      errors,
    };
  }
}
