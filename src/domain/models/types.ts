export const CURRENT_SCHEMA_VERSION = 1 as const;

export interface ExtensionSettings {
  enabled: boolean;
  showNotifications: boolean;
}

export interface QueryParameterMapping {
  id: string;
  key: string;
  value: string;
}

export interface RedirectSite {
  id: string;
  name: string;
  enabled: boolean;
  sortOrder: number;
  sourceBaseUrl: string;
  targetBaseUrl: string;
  matchPathPrefix?: string;
  queryMappings: QueryParameterMapping[];
  queryRemovals: string[];
}

export interface RedirectCategory {
  id: string;
  name: string;
  enabled: boolean;
  sortOrder: number;
  sites: RedirectSite[];
}

export interface RedirectGroup {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  sortOrder: number;
  categories: RedirectCategory[];
}

export interface RedirectConfiguration {
  schemaVersion: number;
  groups: RedirectGroup[];
  settings: ExtensionSettings;
}
