import type {
  RedirectCategory,
  RedirectConfiguration,
  RedirectGroup,
  RedirectSite,
} from '../models/types';

export type ValidationSeverity = 'error' | 'warning';

export interface ValidationIssue {
  code: string;
  field: string;
  message: string;
  severity: ValidationSeverity;
  entityId?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export interface ParsedBaseUrl {
  scheme: 'http' | 'https';
  hostname: string;
  port: string;
  origin: string;
}

export interface UrlTransformResult {
  matched: boolean;
  redirected: boolean;
  originalUrl: string;
  transformedUrl?: string;
  reason?: string;
}

export interface EffectiveSiteEntry {
  group: RedirectGroup;
  category: RedirectCategory;
  site: RedirectSite;
  effectiveEnabled: boolean;
  disabledBy: 'extension' | 'group' | 'category' | 'site' | null;
}

export interface ConflictInfo {
  code: 'SELF_REDIRECT' | 'REDIRECT_LOOP' | 'CHAIN_WARNING' | 'DUPLICATE_SOURCE';
  message: string;
  siteIds: string[];
}

export interface CompiledQueryKeyValue {
  key: string;
  value: string;
  replaceOnly: true;
}

export interface CompiledQueryTransform {
  addOrReplaceParams?: CompiledQueryKeyValue[];
  removeParams?: string[];
}

export interface CompiledDnrRule {
  id: number;
  siteId: string;
  siteName: string;
  sourceOrigin: string;
  targetOrigin: string;
  priority: number;
  action: {
    type: 'redirect';
    redirect: {
      transform: {
        scheme: 'http' | 'https';
        host: string;
        port: string;
        queryTransform?: CompiledQueryTransform;
      };
    };
  };
  condition: {
    regexFilter: string;
    isUrlFilterCaseSensitive: boolean;
    resourceTypes: ['main_frame'];
  };
}

export interface CompilationResult {
  rules: CompiledDnrRule[];
  conflicts: ConflictInfo[];
  skippedSiteIds: string[];
}

export interface StorageLoadResult {
  configuration: RedirectConfiguration;
  recoveredFromError: boolean;
  migratedFromVersion?: number;
  errorMessage?: string;
  validationIssues?: ValidationIssue[];
  rawBackup?: unknown;
}

export interface StorageRepository {
  load(): Promise<StorageLoadResult>;
  save(config: RedirectConfiguration): Promise<void>;
  getRaw(): Promise<unknown>;
}

export interface PermissionChecker {
  hasOriginPermission(origin: string): Promise<boolean>;
  requestOriginPermission(origin: string): Promise<boolean>;
  getGrantedOrigins?(): Promise<string[]>;
}

export interface RuleSyncResult {
  appliedRuleCount: number;
  addedRuleIds: number[];
  removedRuleIds: number[];
  skippedNoPermissionSiteIds: string[];
  conflicts: ConflictInfo[];
  errors: string[];
}
