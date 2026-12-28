# Chrome Integration

Implemented across [`src/domain/RuleCompiler.ts`](../src/domain/RuleCompiler.ts), [`src/infrastructure/chrome/DynamicRulesManager.ts`](../src/infrastructure/chrome/DynamicRulesManager.ts), and [`entrypoints/background.ts`](../entrypoints/background.ts).

## 1. Declarative Net Request Compilation (`RuleCompiler`)

Each eligible, conflict-free, effectively active `RedirectSite` compiles into a `chrome.declarativeNetRequest.Rule`:

```json
{
  "id": 1482091123,
  "priority": 20,
  "action": {
    "type": "redirect",
    "redirect": {
      "transform": {
        "scheme": "http",
        "host": "localhost",
        "port": "8081",
        "queryTransform": {
          "addOrReplaceParams": [
            { "key": "environment", "value": "local", "replaceOnly": true }
          ],
          "removeParams": ["utm_source"]
        }
      }
    }
  },
  "condition": {
    "regexFilter": "^https://portal-dev\\.example\\.com(?::443)?/app(?:[/?#]|$)",
    "isUrlFilterCaseSensitive": true,
    "resourceTypes": ["main_frame"]
  }
}
```

### Verified API Details & Constraints

- **Exact Origin Regex Anchor**: `urlFilter` (`||domain.com`) implicitly matches subdomains; RE2 `regexFilter` guarantees strict scheme, hostname, port, and segment-boundary prefix isolation.
- **Explicit Port Clearing**: When `targetBaseUrl` uses a default scheme port (`80` or `443`), `transform.port` is explicitly set to `""` so Chrome clears non-default ports (e.g., `:8443` → default port).
- **Minimum Chrome Version (`102`)**: Required for `replaceOnly` (Chrome 94+), `declarativeNetRequestWithHostAccess` (Chrome 96+), and MV3 `optional_host_permissions` (Chrome 102+).
- **Priority Ordering**: Rules without a path prefix receive priority `1`; rules with a path prefix receive `10 + segmentCount * 10` so more specific path prefixes win over broader origin rules.
- **Deterministic Rule IDs**: 32-bit FNV-1a hash of `site.id` mapped into `[1, 2_147_483_646]` with deterministic collision resolution. Rule IDs are never saved in JSON exports.

## 2. Dynamic Rule Synchronization (`DynamicRulesManager`)

1. **Serialized Mutex Queue**: Concurrent calls to `sync()` execute strictly sequentially through a promise chain so storage edits and permission updates never interleave.
2. **Permission Gate**: Rules whose `sourceOrigin` lacks granted host permission are excluded (`skippedNoPermissionSiteIds`) and never registered in Chrome.
3. **Regex & Quota Verification**: Uses `chrome.declarativeNetRequest.isRegexSupported` (when present) and enforces `MAX_NUMBER_OF_DYNAMIC_RULES` and `MAX_NUMBER_OF_REGEX_RULES` (1,000), returning the existing managed rule count when a limit error aborts updates.
4. **Idempotent Diffing**: Compares canonicalized JSON of active managed rules against desired rules; skips `updateDynamicRules()` completely when identical.
5. **Managed Rule Isolation & Crash-Safe Pre-Registration**: Tracks Repatho-owned rule IDs in `chrome.storage.local` (`urm_managed_rule_ids`), pre-registers incoming IDs before `updateDynamicRules()` so unexpected service worker termination never strands orphan rules, and never removes unrecognized rules.

## 3. Service Worker Lifecycle (`entrypoints/background.ts`)

Synchronizes DNR rules and updates the extension action badge (`OFF` or active rule count) on:

- `chrome.runtime.onInstalled` (initializes default storage if empty)
- `chrome.runtime.onStartup`
- `chrome.storage.onChanged` (when `urm_config` changes in `local`)
- `chrome.permissions.onAdded` and `chrome.permissions.onRemoved`
- `chrome.runtime.onMessage` (`SYNC_RULES`, `GET_DIAGNOSTICS`), strictly validating sender identity, origin, URL, and tab context via `isAuthorizedExtensionSender()` (`src/shared/messages.ts`)
