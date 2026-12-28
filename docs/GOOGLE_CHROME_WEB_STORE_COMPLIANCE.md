# Google Chrome Web Store Policy & Extension Compliance Audit

- **Product**: Repatho (`repatho`, v1.0.0)
- **Audit Date / Official Policy Access Date**: `2026-12-18`
- **Role**: Chrome Web Store Compliance & Extension Security Assessment
- **Disclaimer**: Passing this internal compliance audit does **not** guarantee Chrome Web Store approval. Only Google can make the final policy determination during official review. Never represent Repatho as officially approved or certified by Google.

---

## 1. Official Policy Sources Consulted (Accessed 2026-12-18)

| Source Title | Official URL |
|---|---|
| Chrome Web Store Developer Program Policies | https://developer.chrome.com/docs/webstore/program-policies/ |
| Chrome Web Store Limited Use Policy | https://developer.chrome.com/docs/webstore/program-policies/limited-use |
| Troubleshooting Chrome Web Store Violations | https://developer.chrome.com/docs/webstore/troubleshooting/ |
| Chrome Web Store Review Process | https://developer.chrome.com/docs/webstore/review-process/ |
| Manifest V3 Overview | https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3 |
| Declare Permissions | https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions |
| `chrome.declarativeNetRequest` API Reference | https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest |

---

## 2. Section-by-Section Assessment

### 2.1 Single Purpose Policy
- **Declared Purpose**: *"Manage user-configured URL redirection rules to redirect browser navigations between development environments and custom destinations."*
- **Assessment**: All implemented features — hierarchical rule organization (`Group → Category → Site`), exact-origin DNR rule compilation, selective query replacement/removal, redirect loop detection, Test URL Simulator, Permissions manager, and JSON import/export — strictly support this single purpose. No unrelated tools, ad injection, feeds, or bundled utilities exist.

### 2.2 URL Redirection & Navigation Modification
- **Assessment**:
  - Repatho starts with zero redirect rules (`groups: []`). No hidden or hardcoded default redirect rules exist.
  - Redirects apply only to `main_frame` navigations matching user-configured origins and optional segment-boundary path prefixes.
  - Every Group, Category, and Site can be individually disabled or deleted, and the entire extension can be paused via Popup or Options.
  - Inherited disabled states and target destinations are transparently surfaced in both `SidebarTree.svelte` and `SiteEditor.svelte`.
  - No remote configuration or external script dictates redirects; JSON imports require schema validation and explicit user confirmation.

### 2.3 Permissions and Host Access Audit

| Permission | Reason Required | Code Consumer | Less-Privileged Alternative? | Install Warning | Timing |
|---|---|---|---|---|---|
| `storage` | Store rule hierarchy, settings, managed DNR IDs, and corrupted config backup locally | `ChromeStorageRepository.ts` | No (`chrome.storage.local` is the standard MV3 persistence API) | None | Install-time |
| `declarativeNetRequestWithHostAccess` | Execute `redirect` transforms (`scheme`, `host`, `port`, `queryTransform`) on `main_frame` requests | `DynamicRulesManager.ts` | Standard `declarativeNetRequest` does **not** permit `redirect` without host access and triggers a broader warning | None | Install-time |
| `optional_host_permissions` (`http://*/*`, `https://*/*`) | Allow runtime permission requests for arbitrary user-configured enterprise/staging HTTP/HTTPS origins | `PermissionService.ts` | Hardcoding domains is impossible because users define custom domains; static `host_permissions` would grant broad upfront access and trigger extended store review | None at install; browser prompt per specific origin (`scheme://host/*`) on user action | Explicit user gesture on save/enable |

- **Enforcement**: Denied permissions save the rule as disabled (or exclude it inside `DynamicRulesManager.sync()`), preventing silent rule activation. `PermissionsModal.svelte` allows users to view and revoke granted origins at any time.
- **Reviewer Interpretation Risk (Low/Medium)**: Having `http://*/*` and `https://*/*` in `optional_host_permissions` may still attract automated reviewer verification checking *why* arbitrary HTTP/HTTPS origins are optional. Clear reviewer notes in the Developer Dashboard explaining the developer local-redirect workflow mitigate extended review delays.

### 2.4 Data-Flow & Limited Use Audit

| Data Element | Access / Storage | External Transmission? | Limited Use Classification |
|---|---|---|---|
| Rule hierarchy & settings | Stored in `chrome.storage.local` (`urm_config`) | Never | User configuration data |
| Managed DNR rule IDs | Stored in `chrome.storage.local` (`urm_managed_rule_ids`) | Never | Internal operational state |
| Corrupted config backup | Stored in `chrome.storage.local` (`urm_corrupted_backup`) only on parse/validation failure | Never | Data-loss prevention |
| UI theme preference | Stored in `chrome.storage.local` (`urm_theme`) and mirrored to `localStorage` | Never | User preference |
| Live navigation URLs & auth tickets | Evaluated natively inside Chrome's `declarativeNetRequest` engine (`main_frame`); Repatho never inspects, logs, or stores visited URLs or tickets | Never | Local transient browser matching only |
| Test URL Simulator input | Evaluated in memory in `UrlTransformer.ts` | Never | User-initiated local preview |
| JSON Export | Downloaded locally via Blob URL or copied to clipboard only on user click | Never | User-initiated backup |

- Verified empirically via bundle inspection and `npm audit --omit=dev` (`0` vulnerabilities): zero analytics, telemetry, remote API calls, or third-party trackers exist.

### 2.5 Privacy Policy & Monetization / Donation Disclosures
- `PRIVACY.md` and `site/privacy.md` / `site/privacy.html` cover all required disclosures: data accessed, local storage keys (`chrome.storage.local` + theme `localStorage` mirrors), local transformation mechanics, non-collection of browsing activity, zero telemetry/background network requests, non-commercial PolyForm 1.0.0 licensing, voluntary PayPal donations (user-initiated external link with zero extension data sent and no unlocked features), deletion/revocation controls, and release prerequisites (public HTTPS URL + verified developer contact email).

### 2.6 Manifest V3 & Security Compliance Audit
- Empirical scan of `.output/chrome-mv3/` confirmed:
  - `manifest_version: 3` with background service worker (`background.js`).
  - **0** occurrences of `eval(`, `new Function(`, or `XMLHttpRequest`.
  - **0** remote `<script>` tags or remotely hosted executable code.
  - External URLs in the Options bundle are limited to static placeholder strings, W3C XML namespaces, Svelte runtime error documentation URLs, and user-initiated external `<a target="_blank" rel="noopener noreferrer">` links (the official GitHub repository and voluntary PayPal donation link); the sole `fetch(` call is Vite's same-origin modulepreload helper.
  - `entrypoints/background.ts` enforces `isAuthorizedExtensionSender()` (checking `sender.id === chrome.runtime.id`, extension origin/URL prefix, and tab-page constraints) and payload schema validation on `chrome.runtime.onMessage`.
  - No content scripts and no `web_accessible_resources` are declared.

### 2.7 Redirect Abuse & Security Scenarios
- **Dangerous Protocols & Internal URLs**: `UrlValidator.ts` rejects `chrome://`, `chrome-extension://`, `file://`, `data:`, `javascript:`, embedded credentials, and port `0`; only `http:` and `https:` origins are valid.
- **Open Redirect / Unintended Domains**: `RuleCompiler.ts` anchors exact `scheme`, `hostname`, `port`, and segment-boundary `matchPathPrefix` using RE2 `regexFilter`.
- **Redirect Loops**: `ConflictDetector.ts` blocks self-redirects, multi-hop cycles, and duplicate active source rules before DNR registration.
- **Malicious Imported JSON**: `ConfigurationMigrator.ts` and `UrlValidator.ts` reject invalid JSON, duplicate IDs, conflicting query rules, and invalid URLs without executing expressions or scripts; overwrite requires explicit confirmation.
- **Developer Destinations**: Legitimate `localhost`, `127.0.0.1`, `[::1]`, and private LAN IP targets remain permitted as required by local web development.

### 2.8 Store Listing & Product Transparency Recommendations
- **Product Name**: `Repatho`
- **Short Description** (≤132 chars): `Every URL, your destination. Redirect configured source URLs to local or custom targets with rule controls.`
- **Detailed Description**: Clearly explain local developer usage (mapping staging/remote URLs to localhost/custom origins while preserving paths, hashes, and query parameters), explicit per-origin permission prompts, and local-only storage.
- **Single Purpose Statement**: *"Redirect browser main-frame navigations between user-configured source origins and custom target origins using local Chrome Declarative Net Request rules."*
- **Reviewer Notes**: Include sample rule setup instructions (e.g., configuring a local test server origin, approving the `chrome.permissions.request` prompt, and verifying via Test URL Simulator / navigation).

---

## 3. Compliance Risk Classification Table

| Policy ID | Official Source | Requirement | Affected Implementation | Risk Level | Assessment | Evidence | Remediation | Verification |
|---|---|---|---|---|---|---|---|---|
| CWS-SP-01 | [Program Policies](https://developer.chrome.com/docs/webstore/program-policies/) | Single, narrow, clearly disclosed purpose | `wxt.config.ts`, `entrypoints/options/App.svelte`, `entrypoints/popup/App.svelte` | Low | Compliant | Every feature serves user-configured URL redirection only | Updated manifest name/description to Repatho single-purpose messaging | Manifest & UI inspection; E2E |
| CWS-RED-01 | [Program Policies](https://developer.chrome.com/docs/webstore/program-policies/) | Transparent, user-controlled navigation modification; no hidden or remote rules | `src/domain/models/defaults.ts`, `src/domain/RuleCompiler.ts`, `src/components/SidebarTree.svelte`, `src/components/SiteEditor.svelte` | Medium | Compliant | Starts empty (`groups: []`); individual & global toggles; clear source→target display; zero remote rule fetching | None required | Unit tests + Playwright E2E verifying empty initial state & toggle behavior |
| CWS-PERM-01 | [Declare Permissions](https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions) | Narrowest permissions; no unnecessary upfront host access | `wxt.config.ts`, `src/application/PermissionService.ts`, `src/infrastructure/chrome/DynamicRulesManager.ts`, `src/components/PermissionsModal.svelte` | Medium | Compliant | Uses `declarativeNetRequestWithHostAccess` + `optional_host_permissions`; requests `scheme://host/*` only on user action; denied permissions block rules | Added `PermissionsModal.svelte` allowing users to view & revoke granted origins in-app | Integration test (`DynamicRulesSync.test.ts`), E2E permission denial & modal test |
| CWS-LU-01 | [Limited Use](https://developer.chrome.com/docs/webstore/program-policies/limited-use) | Data minimization; no browsing history collection, sale, or external transmission | `src/infrastructure/storage/ChromeStorageRepository.ts`, `src/infrastructure/chrome/DynamicRulesManager.ts`, `PRIVACY.md` | Low | Compliant | No network telemetry/analytics; zero background external requests; bundle scan verified zero `XMLHttpRequest` and zero remotely hosted code | `PRIVACY.md` discloses all storage keys including `urm_theme` | Bundle JS scan, `npm audit --omit=dev` (0 vulnerabilities) |
| CWS-PRIV-01 | [Program Policies](https://developer.chrome.com/docs/webstore/program-policies/) | Accessible public Privacy Policy URL & accurate disclosures | `PRIVACY.md` | High (if omitted at submission) | Partially Compliant (Release Prerequisite) | `PRIVACY.md` accurately matches code behavior, but is not yet hosted at a public HTTPS URL with live support email | Host `PRIVACY.md` publicly and finalize developer support email before Dashboard submission | Documented as blocking gate in `CHROME_WEB_STORE_RELEASE_CHECKLIST.md` |
| CWS-MV3-01 | [Manifest V3](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3) | Manifest V3 + no Remotely Hosted Code (RHC) | `wxt.config.ts`, `.output/chrome-mv3/manifest.json`, `.output/chrome-mv3/**/*.js` | Low | Compliant | `manifest_version: 3`; all Svelte 5 & Tailwind assets bundled locally; 0 `eval()`, 0 `new Function()`, 0 remote scripts | None required | Automated bundle scan + manifest validation |
| CWS-SEC-01 | [DNR Reference](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) | Secure message passing, scheme validation, and loop/injection protection | `entrypoints/background.ts`, `src/shared/messages.ts`, `src/domain/UrlValidator.ts`, `src/domain/UrlTransformer.ts`, `src/domain/ConflictDetector.ts` | Low | Compliant | Restricts schemes to `http`/`https`, prevents protocol-relative overrides, rejects backslashes/non-ASCII prefixes and control chars in query keys, blocks cycles via Tarjan SCC | Enforced `isAuthorizedExtensionSender()` and payload validation in `background.ts` | `UrlValidator.test.ts`, `ConflictDetector.test.ts`, `AuditRegressions.test.ts`, `eslint .`, `svelte-check` |
| CWS-UX-01 | [Review Process](https://developer.chrome.com/docs/webstore/review-process/) | Accurate store listing, screenshots, and reviewer testing notes | `site/resources/screenshots/`, `docs/images/options-page.png`, `docs/images/popup.png`, `README.md` | Medium | Partially Compliant (Dashboard Action) | Canonical UI screenshots stored under `site/resources/screenshots/`; non-CWS aspect/alpha gaps documented for manual upload formatting alongside reviewer testing instructions | Format `1280×800` / `640×400` and `440×280` 24-bit no-alpha Store upload images without altering originals & complete Dashboard fields | Checklist verification in `CHROME_WEB_STORE_RELEASE_CHECKLIST.md` & `audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md` |
