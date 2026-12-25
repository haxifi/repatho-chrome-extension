# Security and Chrome Permissions

## 1. Declared Manifest Permissions ([`wxt.config.ts`](../wxt.config.ts))

| Manifest Key | Value | Justification |
|---|---|---|
| `permissions` | `storage` | Persists local redirect rules, managed DNR rule IDs, corrupted recovery backups, and UI theme preference (`urm_theme`) in `chrome.storage.local`. |
| `permissions` | `declarativeNetRequestWithHostAccess` | Executes Chrome's native `main_frame` URL redirect transforms strictly on origins with approved host access, avoiding broad install-time permission warnings. |
| `optional_host_permissions` | `http://*/*`, `https://*/*` | Allows users to configure arbitrary enterprise remote domains or local servers without requesting upfront host access at install time. |
| `minimum_chrome_version` | `102` | Required for MV3 `optional_host_permissions` (102+), `declarativeNetRequestWithHostAccess` (96+), and `replaceOnly` query transforms (94+). |

## 2. Runtime Permission Flow (`PermissionService`)

Implemented in [`src/application/PermissionService.ts`](../src/application/PermissionService.ts):

1. User edits/creates a site or toggles it on in Options (`SiteEditor.svelte` / `SidebarTree.svelte`).
2. Domain validation (`validateSite`) verifies origin-only HTTP/HTTPS syntax and rejects self-redirects and conflicts.
3. Inside the UI click/submit event (preserving Chrome's user-gesture requirement), `PermissionService.requestOriginPermission()` computes the port-stripped Chrome origin match pattern (`${scheme}://${hostname}/*`) because Chrome match patterns forbid explicit port numbers.
4. If the user denies the browser prompt:
   - `extensionState.svelte.ts` saves the site with `enabled: false` and displays an explicit warning banner.
   - `DynamicRulesManager.sync()` independently calls `hasOriginPermission(rule.sourceOrigin)` and excludes any unpermitted rule from Chrome DNR.
5. Users can open **Permissions** (`PermissionsModal.svelte`) in the Options header at any time to inspect all granted host patterns and revoke unused or unwanted origin access.
6. `background.ts` listens to `chrome.permissions.onAdded` and `chrome.permissions.onRemoved` so permissions revoked via `chrome://extensions` immediately synchronize Chrome DNR rules.

## 3. Application & Extension Security Controls

- **Sender Validation**: `entrypoints/background.ts` validates every `chrome.runtime.onMessage` call via `isAuthorizedExtensionSender()` (`sender.id === chrome.runtime.id`, extension origin/URL prefix, and tab-page checks) and verifies payload structure via `isValidBackgroundMessage()`.
- **No Remotely Hosted Code or Dynamic Evaluation**: All scripts are bundled locally by Vite/WXT. No `eval()`, `new Function()`, remote `<script>` tags, or template/JS-evaluated query expressions exist.
- **External Links**: User-initiated external links in the Options toolbar (GitHub repository and PayPal donations) open with `target="_blank" rel="noopener noreferrer"` and send no extension data.
- **Scheme & Injection Safeguards**: `UrlValidator.ts` restricts protocols strictly to `http:` and `https:`, rejecting `chrome://`, `chrome-extension://`, `file://`, `data:`, `javascript:`, embedded credentials, port `0`, backslashes and non-ASCII/control characters in `matchPathPrefix`, and path traversal (`..`). Query keys reject control characters, whitespace, `=`, `&`, `#`, and `?`. `UrlTransformer.ts` mutates `URL` properties directly rather than concatenating strings.
- **Unrelated DNR Rule Isolation**: `DynamicRulesManager` tracks Repatho-owned rule IDs in `urm_managed_rule_ids` and never removes unrecognized dynamic rules.
