import type { RuleSyncResult } from '../domain/interfaces';
import type { RedirectDiagnostics } from '../application/RedirectService';

export type BackgroundMessage =
  | { type: 'SYNC_RULES' }
  | { type: 'GET_DIAGNOSTICS' };

export type BackgroundResponse =
  | { ok: true; syncResult: RuleSyncResult; diagnostics: RedirectDiagnostics }
  | { ok: true; diagnostics: RedirectDiagnostics }
  | { ok: false; error: string };

export interface MessageSenderLike {
  id?: string;
  url?: string;
  origin?: string;
  tab?: unknown;
}

/**
 * Verifies that runtime messages originate from one of this extension's own
 * privileged pages (including open-in-tab pages like options.html), never
 * from an external extension or a web content script context.
 */
export function isAuthorizedExtensionSender(
  sender: MessageSenderLike,
  runtimeId: string | undefined,
  extensionBaseUrl: string,
): boolean {
  if (!runtimeId || sender.id !== runtimeId) {
    return false;
  }

  const normalizedBase = extensionBaseUrl.endsWith('/')
    ? extensionBaseUrl
    : `${extensionBaseUrl}/`;
  const expectedOrigin = normalizedBase.slice(0, -1);

  if (sender.origin !== undefined && sender.origin !== expectedOrigin) {
    return false;
  }

  if (sender.url !== undefined && !sender.url.startsWith(normalizedBase)) {
    return false;
  }

  if (sender.tab !== undefined) {
    const verifiedByUrl =
      typeof sender.url === 'string' && sender.url.startsWith(normalizedBase);
    const verifiedByOrigin =
      typeof sender.origin === 'string' && sender.origin === expectedOrigin;
    return verifiedByUrl || verifiedByOrigin;
  }

  return true;
}
