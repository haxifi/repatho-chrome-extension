import type { RedirectConfiguration, RedirectSite } from '../domain/models/types';
import { createDefaultConfiguration } from '../domain/models/defaults';
import { listSitesWithEffectiveState } from '../domain/Hierarchy';
import { indexConflictsBySiteId } from '../domain/ConflictDetector';
import { canonicalJsonStringify, toReadonlySet } from '../domain/utils';
import type { EffectiveSiteEntry, RuleSyncResult } from '../domain/interfaces';
import {
  ConfigurationService,
  type ImportConfigurationResult,
} from '../application/ConfigurationService';
import {
  hasMatchingGrantedOrigin,
  PermissionService,
} from '../application/PermissionService';
import {
  RedirectService,
  type RedirectDiagnostics,
  type TestUrlMatchResult,
} from '../application/RedirectService';
import { DynamicRulesManager } from '../infrastructure/chrome/DynamicRulesManager';
import {
  ChromeStorageRepository,
  STORAGE_KEYS,
} from '../infrastructure/storage/ChromeStorageRepository';
import type { BackgroundMessage, BackgroundResponse } from '../shared/messages';

const storageRepo = new ChromeStorageRepository();
const configService = new ConfigurationService(storageRepo);
const permissionService = new PermissionService();
const rulesManager = new DynamicRulesManager(storageRepo, permissionService);
const redirectService = new RedirectService(configService, rulesManager, permissionService);

async function sendBackgroundMessage(
  message: BackgroundMessage,
): Promise<BackgroundResponse | null> {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      const response = (await chrome.runtime.sendMessage(message)) as
        | BackgroundResponse
        | undefined;
      return response ?? null;
    }
  } catch {
    // Fallback when service worker is restarting or unavailable
  }
  return null;
}

export interface StatusNotice {
  kind: 'success' | 'warning' | 'error';
  text: string;
}

export function createExtensionState() {
  let configuration = $state<RedirectConfiguration>(createDefaultConfiguration());
  let diagnostics = $state<RedirectDiagnostics | null>(null);
  let grantedOrigins = $state<string[]>([]);
  let corruptedBackup = $state<{ savedAt: string; data: unknown } | null>(null);
  let loading = $state(true);
  let syncing = $state(false);
  let errorMessage = $state<string | null>(null);
  let statusNotice = $state<StatusNotice | null>(null);

  let statusTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingLocalWriteCount = 0;
  let diagnosticsVersion = 0;
  let configLoadVersion = 0;

  const effectiveSites = $derived<EffectiveSiteEntry[]>(
    listSitesWithEffectiveState(configuration),
  );

  const grantedOriginSet = $derived(toReadonlySet(grantedOrigins));

  const conflictsBySiteId = $derived.by(() => {
    const activeSet = toReadonlySet(
      effectiveSites.filter((e) => e.effectiveEnabled).map((e) => e.site.id),
    );
    return indexConflictsBySiteId(activeSet, diagnostics?.conflicts ?? []);
  });

  function notify(kind: StatusNotice['kind'], text: string) {
    if (!configuration.settings.showNotifications && kind === 'success') {
      return;
    }
    statusNotice = { kind, text };
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    statusTimer = setTimeout(() => {
      statusNotice = null;
      statusTimer = null;
    }, 5000);
  }

  function clearNotice() {
    if (statusTimer) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    statusNotice = null;
  }

  function clearError() {
    errorMessage = null;
  }

  function reportSyncErrors(syncResult: RuleSyncResult): boolean {
    if (syncResult.errors.length === 0) return false;
    notify(
      'warning',
      `Rule sync completed with ${syncResult.errors.length} error(s): ${syncResult.errors[0]}`,
    );
    return true;
  }

  async function runAction<T>(task: () => Promise<T>): Promise<T | undefined> {
    errorMessage = null;
    try {
      return await task();
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      return undefined;
    }
  }

  async function runConfigWrite<T>(task: () => Promise<T>): Promise<T> {
    pendingLocalWriteCount++;
    configLoadVersion++;
    try {
      return await task();
    } finally {
      pendingLocalWriteCount = Math.max(0, pendingLocalWriteCount - 1);
    }
  }

  async function refreshPermissions() {
    try {
      grantedOrigins = await permissionService.getGrantedOrigins();
    } catch {
      grantedOrigins = [];
    }
  }

  async function refreshDiagnostics() {
    const version = ++diagnosticsVersion;
    const response = await sendBackgroundMessage({ type: 'GET_DIAGNOSTICS' });
    if (response && response.ok && 'diagnostics' in response) {
      if (version === diagnosticsVersion) {
        diagnostics = response.diagnostics;
      }
      return;
    }
    if (response && !response.ok) {
      errorMessage = response.error;
    }
    const diag = await redirectService.getDiagnostics();
    if (version === diagnosticsVersion) {
      diagnostics = diag;
    }
  }

  async function syncWithBackground(): Promise<RuleSyncResult> {
    syncing = true;
    const version = ++diagnosticsVersion;
    try {
      const response = await sendBackgroundMessage({ type: 'SYNC_RULES' });
      if (response && response.ok && 'syncResult' in response) {
        if (version === diagnosticsVersion) {
          diagnostics = response.diagnostics;
        }
        return response.syncResult;
      }
      if (response && !response.ok) {
        errorMessage = response.error;
        const diag = await redirectService.getDiagnostics();
        if (version === diagnosticsVersion) {
          diagnostics = diag;
        }
        return {
          appliedRuleCount: diag.activeRuleCount,
          addedRuleIds: [],
          removedRuleIds: [],
          skippedNoPermissionSiteIds: diag.skippedNoPermissionSiteIds,
          conflicts: diag.conflicts,
          errors: [response.error, ...diag.errors],
        };
      }
      const fallback = await redirectService.syncConfiguration(configuration);
      const diag = await redirectService.getDiagnostics(fallback);
      if (version === diagnosticsVersion) {
        diagnostics = diag;
      }
      return fallback;
    } finally {
      syncing = false;
    }
  }

  async function loadAll() {
    loading = true;
    errorMessage = null;
    const version = ++configLoadVersion;
    try {
      const loadResult = await configService.initializeIfEmpty();
      if (version === configLoadVersion) {
        configuration = loadResult.configuration;
      }
      corruptedBackup = await storageRepo.getCorruptedBackup();
      await Promise.all([refreshPermissions(), refreshDiagnostics()]);
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
    } finally {
      loading = false;
    }
  }

  function hasPermissionForSite(sourceBaseUrl: string): boolean {
    return hasMatchingGrantedOrigin(sourceBaseUrl, grantedOriginSet);
  }

  async function setGlobalEnabled(enabled: boolean) {
    await runAction(async () => {
      configLoadVersion++;
      configuration = await runConfigWrite(() => configService.updateSettings({ enabled }));
      const syncResult = await syncWithBackground();
      if (reportSyncErrors(syncResult)) return;
      notify(
        'success',
        enabled
          ? `Redirects enabled (${syncResult.appliedRuleCount} active rule${syncResult.appliedRuleCount === 1 ? '' : 's'}).`
          : 'All redirects paused.',
      );
    });
  }

  async function setShowNotifications(showNotifications: boolean) {
    await runAction(async () => {
      configuration = await runConfigWrite(() =>
        configService.updateSettings({ showNotifications }),
      );
    });
  }

  async function createGroup(name: string, description?: string) {
    return runAction(async () => {
      const { configuration: next, group } = await runConfigWrite(() =>
        configService.createGroup({
          name,
          ...(description !== undefined ? { description } : {}),
        }),
      );
      configuration = next;
      const syncResult = await syncWithBackground();
      if (!reportSyncErrors(syncResult)) {
        notify('success', `Group "${group.name}" created.`);
      }
      return group;
    });
  }

  async function updateGroup(
    groupId: string,
    patch: { name?: string; description?: string; enabled?: boolean },
  ) {
    await runAction(async () => {
      configuration = await runConfigWrite(() => configService.updateGroup(groupId, patch));
      const syncResult = await syncWithBackground();
      reportSyncErrors(syncResult);
    });
  }

  async function deleteGroup(groupId: string) {
    await runAction(async () => {
      configuration = await runConfigWrite(() => configService.deleteGroup(groupId));
      const syncResult = await syncWithBackground();
      if (!reportSyncErrors(syncResult)) {
        notify('success', 'Group deleted.');
      }
    });
  }

  async function createCategory(groupId: string, name: string) {
    return runAction(async () => {
      const { configuration: next, category } = await runConfigWrite(() =>
        configService.createCategory(groupId, {
          name,
        }),
      );
      configuration = next;
      const syncResult = await syncWithBackground();
      if (!reportSyncErrors(syncResult)) {
        notify('success', `Category "${category.name}" created.`);
      }
      return category;
    });
  }

  async function updateCategory(
    groupId: string,
    categoryId: string,
    patch: { name?: string; enabled?: boolean },
  ) {
    await runAction(async () => {
      configuration = await runConfigWrite(() =>
        configService.updateCategory(groupId, categoryId, patch),
      );
      const syncResult = await syncWithBackground();
      reportSyncErrors(syncResult);
    });
  }

  async function deleteCategory(groupId: string, categoryId: string) {
    await runAction(async () => {
      configuration = await runConfigWrite(() =>
        configService.deleteCategory(groupId, categoryId),
      );
      const syncResult = await syncWithBackground();
      if (!reportSyncErrors(syncResult)) {
        notify('success', 'Category deleted.');
      }
    });
  }

  async function saveSiteWithPermission(
    groupId: string,
    categoryId: string,
    siteInput: Omit<RedirectSite, 'sortOrder'> & { sortOrder?: number },
  ): Promise<{ saved: boolean; permissionGranted: boolean; site: RedirectSite }> {
    const outcome = await runAction(async () => {
      let permissionGranted = await permissionService.hasOriginPermission(
        siteInput.sourceBaseUrl,
      );

      if (!permissionGranted && siteInput.enabled) {
        permissionGranted = await permissionService.requestOriginPermission(
          siteInput.sourceBaseUrl,
        );
      }

      await refreshPermissions();

      const effectiveSiteToSave =
        siteInput.enabled && !permissionGranted
          ? { ...siteInput, enabled: false }
          : siteInput;

      const { configuration: next, site } = await runConfigWrite(() =>
        configService.saveSite(groupId, categoryId, effectiveSiteToSave),
      );
      configuration = next;
      const syncResult = await syncWithBackground();

      if (siteInput.enabled && !permissionGranted) {
        const suffix =
          syncResult.errors.length > 0
            ? ` Rule sync also reported ${syncResult.errors.length} error(s): ${syncResult.errors[0]}`
            : '';
        notify(
          'warning',
          `Host permission was denied for ${site.sourceBaseUrl}. "${site.name}" was saved as disabled and is not active.${suffix}`,
        );
        return { saved: true, permissionGranted: false, site };
      }

      if (reportSyncErrors(syncResult)) {
        return { saved: true, permissionGranted, site };
      }

      if (
        syncResult.conflicts.some(
          (c) =>
            (c.code === 'REDIRECT_LOOP' && c.siteIds.includes(site.id)) ||
            (c.code === 'DUPLICATE_SOURCE' && c.siteIds.slice(1).includes(site.id)) ||
            (c.code === 'SELF_REDIRECT' && c.siteIds.includes(site.id)),
        )
      ) {
        notify(
          'warning',
          `Saved "${site.name}", but it is blocked by a redirect conflict or loop.`,
        );
      } else {
        notify('success', `Saved "${site.name}".`);
      }

      return { saved: true, permissionGranted, site };
    });

    return (
      outcome ?? {
        saved: false,
        permissionGranted: false,
        site: { ...siteInput, sortOrder: siteInput.sortOrder ?? 0 },
      }
    );
  }

  async function toggleSiteEnabled(
    groupId: string,
    categoryId: string,
    site: RedirectSite,
    enabled: boolean,
  ): Promise<boolean> {
    const result = await runAction(async () => {
      if (enabled) {
        const granted = await permissionService.requestOriginPermission(site.sourceBaseUrl);
        await refreshPermissions();
        if (!granted) {
          notify(
            'warning',
            `Permission denied for ${site.sourceBaseUrl}. "${site.name}" remains disabled.`,
          );
          return false;
        }
      }

      configuration = await runConfigWrite(() =>
        configService.setSiteEnabled(groupId, categoryId, site.id, enabled),
      );
      const syncResult = await syncWithBackground();
      if (reportSyncErrors(syncResult)) return true;
      notify('success', enabled ? `Enabled "${site.name}".` : `Paused "${site.name}".`);
      return true;
    });
    return result ?? false;
  }

  async function requestSitePermission(site: RedirectSite): Promise<boolean> {
    const result = await runAction(async () => {
      const granted = await permissionService.requestOriginPermission(site.sourceBaseUrl);
      await refreshPermissions();
      const syncResult = await syncWithBackground();
      if (granted) {
        if (!reportSyncErrors(syncResult)) {
          notify('success', `Host permission granted for ${site.sourceBaseUrl}.`);
        }
      } else {
        notify('warning', `Host permission denied for ${site.sourceBaseUrl}.`);
      }
      return granted;
    });
    return result ?? false;
  }

  async function revokeOriginPermission(originPattern: string): Promise<boolean> {
    const result = await runAction(async () => {
      const removed = await permissionService.removeOriginPattern(originPattern);
      await refreshPermissions();
      const syncResult = await syncWithBackground();
      if (removed) {
        if (!reportSyncErrors(syncResult)) {
          notify('success', `Revoked host permission for ${originPattern}.`);
        }
      } else {
        notify('warning', `Could not revoke host permission for ${originPattern}.`);
      }
      return removed;
    });
    return result ?? false;
  }

  async function deleteSite(groupId: string, categoryId: string, siteId: string) {
    await runAction(async () => {
      configuration = await runConfigWrite(() =>
        configService.deleteSite(groupId, categoryId, siteId),
      );
      const syncResult = await syncWithBackground();
      if (!reportSyncErrors(syncResult)) {
        notify('success', 'Site rule deleted.');
      }
    });
  }

  function exportConfigurationJson(): string {
    return configService.exportToJson(configuration);
  }

  function validateImportJson(jsonText: string): ImportConfigurationResult {
    return configService.parseAndValidateImport(jsonText);
  }

  async function applyImport(imported: RedirectConfiguration) {
    await runAction(async () => {
      configuration = await runConfigWrite(() =>
        configService.applyImportedConfiguration(imported),
      );
      const syncResult = await syncWithBackground();
      if (reportSyncErrors(syncResult)) return;
      if (syncResult.skippedNoPermissionSiteIds.length > 0) {
        notify(
          'warning',
          `Configuration imported. ${syncResult.skippedNoPermissionSiteIds.length} active site(s) require host permission approval before activating.`,
        );
      } else {
        notify('success', 'Configuration imported and rules synchronized.');
      }
    });
  }

  async function simulateUrl(rawUrl: string): Promise<TestUrlMatchResult> {
    return redirectService.simulateUrl(configuration, rawUrl);
  }

  async function dismissCorruptedBackup() {
    await runAction(async () => {
      await storageRepo.clearCorruptedBackup();
      corruptedBackup = null;
    });
  }

  function connect(): () => void {
    void loadAll();

    const handleStorageChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== 'local') return;
      const configChange = changes[STORAGE_KEYS.CONFIGURATION];
      if (configChange) {
        const nextRaw = configChange.newValue;
        const matchesCurrentState =
          nextRaw !== undefined &&
          canonicalJsonStringify(nextRaw) === canonicalJsonStringify(configuration);
        if (pendingLocalWriteCount === 0 && !matchesCurrentState) {
          const version = ++configLoadVersion;
          void configService
            .load()
            .then(async (res) => {
              if (version !== configLoadVersion) return;
              configuration = res.configuration;
              corruptedBackup = await storageRepo.getCorruptedBackup();
              await refreshDiagnostics();
            })
            .catch((err) => {
              errorMessage = err instanceof Error ? err.message : String(err);
            });
        }
      }
      if (changes[STORAGE_KEYS.CORRUPTED_BACKUP]) {
        void storageRepo
          .getCorruptedBackup()
          .then((backup) => {
            corruptedBackup = backup;
          })
          .catch(() => undefined);
      }
    };

    const handlePermissionsChanged = () => {
      void Promise.all([refreshPermissions(), refreshDiagnostics()]).catch(() => undefined);
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleStorageChanged);
    }
    if (typeof chrome !== 'undefined' && chrome.permissions?.onAdded) {
      chrome.permissions.onAdded.addListener(handlePermissionsChanged);
    }
    if (typeof chrome !== 'undefined' && chrome.permissions?.onRemoved) {
      chrome.permissions.onRemoved.addListener(handlePermissionsChanged);
    }

    return () => {
      if (statusTimer) {
        clearTimeout(statusTimer);
        statusTimer = null;
      }
      if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
        chrome.storage.onChanged.removeListener(handleStorageChanged);
      }
      if (typeof chrome !== 'undefined' && chrome.permissions?.onAdded) {
        chrome.permissions.onAdded.removeListener(handlePermissionsChanged);
      }
      if (typeof chrome !== 'undefined' && chrome.permissions?.onRemoved) {
        chrome.permissions.onRemoved.removeListener(handlePermissionsChanged);
      }
    };
  }

  return {
    get configuration() {
      return configuration;
    },
    get diagnostics() {
      return diagnostics;
    },
    get grantedOrigins() {
      return grantedOrigins;
    },
    get corruptedBackup() {
      return corruptedBackup;
    },
    get loading() {
      return loading;
    },
    get syncing() {
      return syncing;
    },
    get errorMessage() {
      return errorMessage;
    },
    get statusNotice() {
      return statusNotice;
    },
    get effectiveSites() {
      return effectiveSites;
    },
    get conflictsBySiteId() {
      return conflictsBySiteId;
    },
    connect,
    loadAll,
    clearNotice,
    clearError,
    hasPermissionForSite,
    setGlobalEnabled,
    setShowNotifications,
    createGroup,
    updateGroup,
    deleteGroup,
    createCategory,
    updateCategory,
    deleteCategory,
    saveSiteWithPermission,
    toggleSiteEnabled,
    requestSitePermission,
    revokeOriginPermission,
    deleteSite,
    exportConfigurationJson,
    validateImportJson,
    applyImport,
    simulateUrl,
    dismissCorruptedBackup,
    syncWithBackground,
  };
}
