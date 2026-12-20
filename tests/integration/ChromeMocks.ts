import type { ChromeStorageAreaLike } from '@/src/infrastructure/storage/ChromeStorageRepository';
import type { ChromePermissionsApiLike } from '@/src/application/PermissionService';
import type { DeclarativeNetRequestApiLike } from '@/src/infrastructure/chrome/DynamicRulesManager';

export class InMemoryStorageArea implements ChromeStorageAreaLike {
  public readonly store = new Map<string, unknown>();
  public setCallCount = 0;

  async get(
    keys?: string | string[] | Record<string, unknown> | null,
  ): Promise<Record<string, unknown>> {
    if (keys === undefined || keys === null) {
      return Object.fromEntries(
        Array.from(this.store.entries(), ([k, v]) => [k, structuredClone(v)]),
      );
    }
    if (typeof keys === 'string') {
      return this.store.has(keys) ? { [keys]: structuredClone(this.store.get(keys)) } : {};
    }
    const keyList = Array.isArray(keys) ? keys : Object.keys(keys);
    const out: Record<string, unknown> = {};
    for (const k of keyList) {
      if (this.store.has(k)) {
        out[k] = structuredClone(this.store.get(k));
      } else if (!Array.isArray(keys)) {
        out[k] = structuredClone(keys[k]);
      }
    }
    return out;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.setCallCount++;
    for (const [k, v] of Object.entries(items)) {
      this.store.set(k, structuredClone(v));
    }
  }

  async remove(keys: string | string[]): Promise<void> {
    const list = Array.isArray(keys) ? keys : [keys];
    for (const k of list) {
      this.store.delete(k);
    }
  }
}

function matchesChromeOriginPattern(grantedPattern: string, requestedOrigin: string): boolean {
  if (grantedPattern === requestedOrigin) return true;
  if (grantedPattern === '<all_urls>' || grantedPattern === '*://*/*') return true;
  if (grantedPattern.endsWith('://*/*')) {
    const grantedScheme = grantedPattern.slice(0, grantedPattern.indexOf('://'));
    const reqSchemeEnd = requestedOrigin.indexOf('://');
    if (reqSchemeEnd !== -1) {
      return requestedOrigin.slice(0, reqSchemeEnd) === grantedScheme;
    }
  }
  return false;
}

export class MockPermissionsApi implements ChromePermissionsApiLike {
  public readonly grantedOrigins = new Set<string>();
  public nextRequestDecision = true;
  public getAllCallCount = 0;

  async contains(permissions: chrome.permissions.Permissions): Promise<boolean> {
    const origins = permissions.origins ?? [];
    return origins.every((requested) =>
      Array.from(this.grantedOrigins).some((granted) =>
        matchesChromeOriginPattern(granted, requested),
      ),
    );
  }

  async request(permissions: chrome.permissions.Permissions): Promise<boolean> {
    if (!this.nextRequestDecision) return false;
    for (const o of permissions.origins ?? []) {
      this.grantedOrigins.add(o);
    }
    return true;
  }

  async remove(permissions: chrome.permissions.Permissions): Promise<boolean> {
    for (const o of permissions.origins ?? []) {
      this.grantedOrigins.delete(o);
    }
    return true;
  }

  async getAll(): Promise<chrome.permissions.Permissions> {
    this.getAllCallCount++;
    return { origins: Array.from(this.grantedOrigins) };
  }
}

export class MockDeclarativeNetRequestApi implements DeclarativeNetRequestApiLike {
  public rules: chrome.declarativeNetRequest.Rule[] = [];
  public updateCallCount = 0;
  public failNextUpdateWith: Error | null = null;
  public unsupportedRegexes = new Set<string>();
  public MAX_NUMBER_OF_DYNAMIC_RULES = 5000;
  public MAX_NUMBER_OF_REGEX_RULES = 1000;

  async isRegexSupported(
    regexOptions: chrome.declarativeNetRequest.RegexOptions,
  ): Promise<chrome.declarativeNetRequest.IsRegexSupportedResult> {
    if (this.unsupportedRegexes.has(regexOptions.regex)) {
      return { isSupported: false, reason: 'memoryLimitExceeded' };
    }
    try {
      new RegExp(regexOptions.regex);
      return { isSupported: true };
    } catch {
      return { isSupported: false, reason: 'syntaxError' };
    }
  }

  async getDynamicRules(
    filter?: chrome.declarativeNetRequest.GetRulesFilter,
  ): Promise<chrome.declarativeNetRequest.Rule[]> {
    if (filter?.ruleIds) {
      const set = new Set(filter.ruleIds);
      return structuredClone(this.rules.filter((r) => set.has(r.id)));
    }
    return structuredClone(this.rules);
  }

  async updateDynamicRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions,
  ): Promise<void> {
    this.updateCallCount++;
    if (this.failNextUpdateWith) {
      const err = this.failNextUpdateWith;
      this.failNextUpdateWith = null;
      throw err;
    }

    const removeSet = new Set(options.removeRuleIds ?? []);
    const remaining = this.rules.filter((r) => !removeSet.has(r.id));
    const existingIds = new Set(remaining.map((r) => r.id));

    for (const addRule of options.addRules ?? []) {
      if (existingIds.has(addRule.id)) {
        throw new Error(`Rule with id ${addRule.id} does not have a unique ID.`);
      }
      remaining.push(structuredClone(addRule));
      existingIds.add(addRule.id);
    }

    if (remaining.length > this.MAX_NUMBER_OF_DYNAMIC_RULES) {
      throw new Error(
        `Dynamic rule count (${remaining.length}) exceeded MAX_NUMBER_OF_DYNAMIC_RULES (${this.MAX_NUMBER_OF_DYNAMIC_RULES}).`,
      );
    }
    const regexCount = remaining.filter((r) => typeof r.condition.regexFilter === 'string').length;
    if (regexCount > this.MAX_NUMBER_OF_REGEX_RULES) {
      throw new Error(
        `Regex rule count (${regexCount}) exceeded MAX_NUMBER_OF_REGEX_RULES (${this.MAX_NUMBER_OF_REGEX_RULES}).`,
      );
    }

    this.rules = remaining;
  }
}
