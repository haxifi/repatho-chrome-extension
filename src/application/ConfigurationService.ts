import type {
  ExtensionSettings,
  RedirectCategory,
  RedirectConfiguration,
  RedirectGroup,
  RedirectSite,
} from '../domain/models/types';
import {
  createDefaultConfiguration,
  createEmptyCategory,
  createEmptyGroup,
  createEmptySite,
} from '../domain/models/defaults';
import type { StorageLoadResult, StorageRepository, ValidationResult } from '../domain/interfaces';
import {
  migrateAndValidateConfiguration,
  prepareConfigurationForExport,
} from '../domain/ConfigurationMigrator';
import {
  normalizeBaseUrl,
  validateAndNormalizePathPrefix,
  validateSite,
} from '../domain/UrlValidator';
import { setSiteEnabled as domainSetSiteEnabled } from '../domain/Hierarchy';

export interface ImportConfigurationResult {
  valid: boolean;
  configuration?: RedirectConfiguration;
  migratedFromVersion?: number;
  validation: ValidationResult;
}

export class ConfigurationService {
  private readonly repository: StorageRepository;
  private mutationQueue: Promise<unknown> = Promise.resolve();

  constructor(repository: StorageRepository) {
    this.repository = repository;
  }

  private enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.mutationQueue.then(operation, operation);
    this.mutationQueue = next.catch(() => undefined);
    return next;
  }

  async initializeIfEmpty(): Promise<StorageLoadResult> {
    return this.enqueueMutation(async () => {
      const raw = await this.repository.getRaw();
      if (raw === undefined) {
        const initial = createDefaultConfiguration();
        await this.repository.save(initial);
        return {
          configuration: initial,
          recoveredFromError: false,
        };
      }
      return this.repository.load();
    });
  }

  async load(): Promise<StorageLoadResult> {
    return this.repository.load();
  }

  async save(config: RedirectConfiguration): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      await this.repository.save(config);
      return config;
    });
  }

  async updateSettings(
    partial: Partial<ExtensionSettings>,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        settings: {
          ...configuration.settings,
          ...partial,
        },
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  async createGroup(input: {
    name: string;
    description?: string;
    enabled?: boolean;
  }): Promise<{ configuration: RedirectConfiguration; group: RedirectGroup }> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const nextOrder =
        configuration.groups.reduce((max, g) => Math.max(max, g.sortOrder), -1) + 1;
      const group = createEmptyGroup({
        name: input.name.trim(),
        ...(input.description !== undefined && input.description.trim() !== ''
          ? { description: input.description.trim() }
          : {}),
        enabled: input.enabled ?? true,
        sortOrder: nextOrder,
      });
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: [...configuration.groups, group],
      };
      await this.repository.save(updated);
      return { configuration: updated, group };
    });
  }

  async updateGroup(
    groupId: string,
    patch: Partial<Pick<RedirectGroup, 'name' | 'description' | 'enabled' | 'sortOrder'>>,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((group) => {
          if (group.id !== groupId) return group;
          const nextDescription =
            patch.description !== undefined
              ? patch.description.trim() || undefined
              : group.description;
          const next: RedirectGroup = {
            ...group,
            ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
            ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
            ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
          };
          if (nextDescription !== undefined) {
            next.description = nextDescription;
          } else {
            delete next.description;
          }
          return next;
        }),
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  async deleteGroup(groupId: string): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.filter((g) => g.id !== groupId),
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  async createCategory(
    groupId: string,
    input: { name: string; enabled?: boolean },
  ): Promise<{ configuration: RedirectConfiguration; category: RedirectCategory }> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const targetGroup = configuration.groups.find((g) => g.id === groupId);
      if (!targetGroup) {
        throw new Error(`Group "${groupId}" not found.`);
      }
      const nextOrder =
        targetGroup.categories.reduce((max, c) => Math.max(max, c.sortOrder), -1) + 1;
      const category = createEmptyCategory({
        name: input.name.trim(),
        enabled: input.enabled ?? true,
        sortOrder: nextOrder,
      });
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((g) =>
          g.id === groupId ? { ...g, categories: [...g.categories, category] } : g,
        ),
      };
      await this.repository.save(updated);
      return { configuration: updated, category };
    });
  }

  async updateCategory(
    groupId: string,
    categoryId: string,
    patch: Partial<Pick<RedirectCategory, 'name' | 'enabled' | 'sortOrder'>>,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((group) => {
          if (group.id !== groupId) return group;
          return {
            ...group,
            categories: group.categories.map((cat) => {
              if (cat.id !== categoryId) return cat;
              return {
                ...cat,
                ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
                ...(patch.enabled !== undefined ? { enabled: patch.enabled } : {}),
                ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
              };
            }),
          };
        }),
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  async deleteCategory(
    groupId: string,
    categoryId: string,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((g) =>
          g.id === groupId
            ? { ...g, categories: g.categories.filter((c) => c.id !== categoryId) }
            : g,
        ),
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  async saveSite(
    groupId: string,
    categoryId: string,
    siteInput: Omit<RedirectSite, 'sortOrder'> & { sortOrder?: number },
  ): Promise<{ configuration: RedirectConfiguration; site: RedirectSite }> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const group = configuration.groups.find((g) => g.id === groupId);
      const category = group?.categories.find((c) => c.id === categoryId);
      if (!group || !category) {
        throw new Error(`Category "${categoryId}" in group "${groupId}" not found.`);
      }

      const existingIndex = category.sites.findIndex((s) => s.id === siteInput.id);
      const existingSite = existingIndex >= 0 ? category.sites[existingIndex] : undefined;
      const nextSortOrder =
        siteInput.sortOrder ??
        existingSite?.sortOrder ??
        category.sites.reduce((max, s) => Math.max(max, s.sortOrder), -1) + 1;

      const normalizedSource =
        normalizeBaseUrl(siteInput.sourceBaseUrl) ?? siteInput.sourceBaseUrl.trim();
      const normalizedTarget =
        normalizeBaseUrl(siteInput.targetBaseUrl) ?? siteInput.targetBaseUrl.trim();
      const prefixCheck = validateAndNormalizePathPrefix(siteInput.matchPathPrefix);

      const normalizedSite = createEmptySite({
        id: siteInput.id,
        name: siteInput.name.trim(),
        enabled: siteInput.enabled,
        sortOrder: nextSortOrder,
        sourceBaseUrl: normalizedSource,
        targetBaseUrl: normalizedTarget,
        ...(prefixCheck.ok && prefixCheck.value !== undefined
          ? { matchPathPrefix: prefixCheck.value }
          : siteInput.matchPathPrefix
            ? { matchPathPrefix: siteInput.matchPathPrefix }
            : {}),
        queryMappings: siteInput.queryMappings.map((m) => ({
          id: m.id,
          key: m.key.trim(),
          value: m.value,
        })),
        queryRemovals: siteInput.queryRemovals.map((k) => k.trim()),
      });

      const siteValidation = validateSite(normalizedSite);
      if (!siteValidation.valid) {
        throw new Error(siteValidation.issues.map((i) => i.message).join('; '));
      }

      const nextSites =
        existingIndex >= 0
          ? category.sites.map((s) => (s.id === normalizedSite.id ? normalizedSite : s))
          : [...category.sites, normalizedSite];

      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                categories: g.categories.map((c) =>
                  c.id === categoryId ? { ...c, sites: nextSites } : c,
                ),
              }
            : g,
        ),
      };

      await this.repository.save(updated);
      return { configuration: updated, site: normalizedSite };
    });
  }

  async setSiteEnabled(
    groupId: string,
    categoryId: string,
    siteId: string,
    enabled: boolean,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated = domainSetSiteEnabled(
        configuration,
        groupId,
        categoryId,
        siteId,
        enabled,
      );
      await this.repository.save(updated);
      return updated;
    });
  }

  async deleteSite(
    groupId: string,
    categoryId: string,
    siteId: string,
  ): Promise<RedirectConfiguration> {
    return this.enqueueMutation(async () => {
      const { configuration } = await this.repository.load();
      const updated: RedirectConfiguration = {
        ...configuration,
        groups: configuration.groups.map((g) =>
          g.id === groupId
            ? {
                ...g,
                categories: g.categories.map((c) =>
                  c.id === categoryId
                    ? { ...c, sites: c.sites.filter((s) => s.id !== siteId) }
                    : c,
                ),
              }
            : g,
        ),
      };
      await this.repository.save(updated);
      return updated;
    });
  }

  exportToJson(config: RedirectConfiguration): string {
    const clean = prepareConfigurationForExport(config);
    return JSON.stringify(clean, null, 2);
  }

  parseAndValidateImport(jsonText: string): ImportConfigurationResult {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      return {
        valid: false,
        validation: {
          valid: false,
          issues: [
            {
              code: 'INVALID_JSON',
              field: 'root',
              message: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
              severity: 'error',
            },
          ],
        },
      };
    }

    const migrationResult = migrateAndValidateConfiguration(parsed);
    if (migrationResult.recoveredFromError) {
      const issues =
        migrationResult.validationIssues && migrationResult.validationIssues.length > 0
          ? migrationResult.validationIssues
          : [
              {
                code: 'IMPORT_VALIDATION_FAILED',
                field: 'root',
                message:
                  migrationResult.errorMessage ?? 'Imported configuration is invalid.',
                severity: 'error' as const,
              },
            ];
      return {
        valid: false,
        validation: {
          valid: false,
          issues,
        },
      };
    }

    return {
      valid: true,
      configuration: prepareConfigurationForExport(migrationResult.configuration),
      ...(migrationResult.migratedFromVersion !== undefined
        ? { migratedFromVersion: migrationResult.migratedFromVersion }
        : {}),
      validation: { valid: true, issues: [] },
    };
  }

  async applyImportedConfiguration(
    imported: RedirectConfiguration,
  ): Promise<RedirectConfiguration> {
    const clean = prepareConfigurationForExport(imported);
    return this.save(clean);
  }
}
