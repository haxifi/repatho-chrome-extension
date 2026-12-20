import { ConfigurationService } from '@/src/application/ConfigurationService';
import { PermissionService } from '@/src/application/PermissionService';
import { RedirectService } from '@/src/application/RedirectService';
import { DynamicRulesManager } from '@/src/infrastructure/chrome/DynamicRulesManager';
import {
  ChromeStorageRepository,
  STORAGE_KEYS,
} from '@/src/infrastructure/storage/ChromeStorageRepository';
import {
  isAuthorizedExtensionSender,
  type BackgroundMessage,
  type BackgroundResponse,
} from '@/src/shared/messages';

export default defineBackground(() => {
  const storageRepo = new ChromeStorageRepository();
  const configService = new ConfigurationService(storageRepo);
  const permissionService = new PermissionService();
  const rulesManager = new DynamicRulesManager(storageRepo, permissionService);
  const redirectService = new RedirectService(
    configService,
    rulesManager,
    permissionService,
  );

  const updateBadge = async (globalEnabled: boolean, activeRuleCount: number) => {
    try {
      if (!globalEnabled) {
        await chrome.action.setBadgeText({ text: 'OFF' });
        await chrome.action.setBadgeBackgroundColor({ color: '#64748b' });
      } else if (activeRuleCount > 0) {
        await chrome.action.setBadgeText({ text: String(activeRuleCount) });
        await chrome.action.setBadgeBackgroundColor({ color: '#0067C0' });
      } else {
        await chrome.action.setBadgeText({ text: '' });
      }
    } catch {
      // Ignore badge failures in restricted browser contexts
    }
  };

  const performSync = async () => {
    const { configuration, syncResult } = await redirectService.syncFromStorage();
    await updateBadge(configuration.settings.enabled, syncResult.appliedRuleCount);
    return syncResult;
  };

  chrome.runtime.onInstalled.addListener(() => {
    void redirectService
      .initialize()
      .then(({ loadResult, syncResult }) =>
        updateBadge(loadResult.configuration.settings.enabled, syncResult.appliedRuleCount),
      )
      .catch(() => undefined);
  });

  chrome.runtime.onStartup.addListener(() => {
    void performSync().catch(() => undefined);
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[STORAGE_KEYS.CONFIGURATION]) {
      void performSync().catch(() => undefined);
    }
  });

  if (chrome.permissions?.onAdded) {
    chrome.permissions.onAdded.addListener(() => {
      void performSync().catch(() => undefined);
    });
  }

  if (chrome.permissions?.onRemoved) {
    chrome.permissions.onRemoved.addListener(() => {
      void performSync().catch(() => undefined);
    });
  }

  const isValidBackgroundMessage = (msg: unknown): msg is BackgroundMessage => {
    if (typeof msg !== 'object' || msg === null) return false;
    const candidate = msg as { type?: unknown };
    return candidate.type === 'SYNC_RULES' || candidate.type === 'GET_DIAGNOSTICS';
  };

  chrome.runtime.onMessage.addListener(
    (
      message: unknown,
      sender,
      sendResponse: (response: BackgroundResponse) => void,
    ) => {
      if (
        !isAuthorizedExtensionSender(
          sender,
          chrome.runtime.id,
          chrome.runtime.getURL(''),
        )
      ) {
        sendResponse({ ok: false, error: 'Unauthorized message sender.' });
        return false;
      }

      if (!isValidBackgroundMessage(message)) {
        return false;
      }

      if (message.type === 'SYNC_RULES') {
        void performSync()
          .then(async (syncResult) => {
            const diagnostics = await redirectService.getDiagnostics(syncResult);
            sendResponse({ ok: true, syncResult, diagnostics });
          })
          .catch((err: unknown) =>
            sendResponse({
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        return true;
      }

      if (message.type === 'GET_DIAGNOSTICS') {
        void redirectService
          .getDiagnostics()
          .then(async (diagnostics) => {
            await updateBadge(diagnostics.globalEnabled, diagnostics.activeRuleCount);
            sendResponse({ ok: true, diagnostics });
          })
          .catch((err: unknown) =>
            sendResponse({
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            }),
          );
        return true;
      }

      return false;
    },
  );
});
