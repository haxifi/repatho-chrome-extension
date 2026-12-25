# Repatho — Production Readiness, QA & Documentation Audit Report

**Audit Date:** 2026-12-25  
**Repository:** `https://github.com/haxifi/repatho-chrome-extension`  
**Branch:** `fix/bug-hunter-comprehensive-audit` (based on `main` at `fe76113`)  
**Product Version:** `1.0.0` (Chrome Manifest V3, `minimum_chrome_version: "102"`)  
**Node.js Runtime Tested:** `v26.15.1` (matching `.nvmrc` and `package.json` `engines.node`)

---

## 1. Executive Summary

An independent, end-to-end production-readiness audit was performed across the Repatho Chrome extension, its automated test suite, CI/CD workflows, dependencies and licenses, local Markdown documentation (`README.md`, `PRIVACY.md`, `docs/`), and the standalone static website (`site/`).

- **Overall Repository Quality:** High — strict TypeScript (`strict: true`, zero `any`), clean layered architecture (`src/domain` completely isolated from Svelte/DOM/Chrome APIs), minimal Manifest V3 permissions, zero unsafe DOM sinks (`{@html`, `innerHTML`, `eval`, `new Function`, `XMLHttpRequest`), zero telemetry, and clean permissive transitive dependency licensing.
- **Production Readiness Assessment:** **Ready with documented limitations** (no critical runtime blockers remain in code; external Chrome Web Store publisher metadata and an upstream dev-only transitive advisory remain open).
- **Critical Findings:** `0` critical runtime security or data-loss defects discovered.
- **Main Improvements Delivered in This Pass:**
  - **Bundle & Packaging Fix (`PR-01`):** Excluded `public/google-store/*` marketing assets from the compiled extension bundle and release ZIP via WXT's `build:publicAssets` hook — reducing `.output/chrome-mv3/` from **718.97 kB → 266.17 kB** (**−63.0%**) and `.output/repatho-1.0.0-chrome.zip` from **534.02 kB → 81.85 kB** (**−84.7%**).
  - **Validation & Error-Handling Hardening (`PR-06`, `PR-07`, `PR-08`):** Closed control-character query key gap (`[\x00-\x1F\x7F]`), ensured all rule-syncing store mutations (`createGroup`, `updateGroup`, `deleteGroup`, `createCategory`, `updateCategory`, `deleteCategory`, `deleteSite`, and permission-denied `saveSiteWithPermission`) surface DNR sync errors instead of masking them behind success notices, preserved `SiteEditor` selection on failed delete, and focused `#entity-name-input` on empty modal submit.
  - **Website Fixes (`PR-02`, `PR-03`, `PR-04`, `PR-05`):** Removed hardcoded `?hl=it` locale from the English site's Chrome Web Store URL, added `<link rel="canonical">`, Open Graph, and Twitter Card metadata to `site/index.html` and `site/privacy.html`, fixed above-the-fold hero screenshot blank-frame paint (`decoding="sync"`), updated privacy wording for optional GitHub/PayPal links, and corrected privacy subtitle grammar.
  - **Documentation Synchronization (`PR-09`):** Synchronized `README.md`, `PRIVACY.md`, `site/README.md`, `site/privacy.md`, `site/privacy.html`, and 11 documents under `docs/` with the actual implementation, exact test counts (`9` unit files / `45` tests + `3` integration files / `14` tests = `59` total), `isAuthorizedExtensionSender()`, `public/google-store/` exclusion, and GitHub link disclosures.
- **Main Remaining Risks:** Publisher support email placeholder required before CWS submission; upstream dev-only `domutils@3.2.2` advisory inside `wxt -> linkedom -> htmlparser2` (`0` production vulnerabilities); external network endpoints (Chrome Web Store, GitHub, PayPal, Cloudflare) were not fetched live during offline/local QA.

---

## 2. Previous Audit Verification (`BUG_HUNTER_REPORT.md`)

All 15 items from `BUG_HUNTER_REPORT.md` (commits `158afa1`, `9d099d6`, `72a005d`, `93c7e91`) were independently re-checked against the source code, tests, and rendered UI:

| Previous ID | Description | Independent Verification Status | Notes |
|---|---|---|---|
| `BH-01` | Backslash rejection in `matchPathPrefix` | **Verified and resolved** | Confirmed in `UrlValidator.ts` (`PATH_PREFIX_BACKSLASH`) and covered by unit tests |
| `BH-02` | Accurate `appliedRuleCount` on DNR rule-limit overflow | **Verified and resolved** | Confirmed in `DynamicRulesManager.ts` and integration test (`appliedRuleCount === 1`) |
| `BH-03` | Sync error surfacing & `configLoadVersion` race guard | **Partially resolved → Completed (`PR-06`)** | `configLoadVersion` worked cleanly, but `createGroup`, `updateGroup`, `deleteGroup`, `createCategory`, `updateCategory`, `deleteCategory`, `deleteSite`, and denied-permission `saveSiteWithPermission` still ignored `syncResult.errors`; now all fixed |
| `BH-04` | Cross-tab theme change overwritten by stale `loadFromStorage()` | **Verified and resolved** | `explicitUserChange = true` set in both `chrome.storage.onChanged` and `window` `storage` listeners |
| `BH-05` | Timer cleanup & dismissible error banner in Options | **Verified and resolved** | `themeAnnouncementTimer` cleared on teardown; `clearError()` button present with `focus-visible` ring |
| `BH-06` | `openOptions()` error handling in Popup | **Verified and resolved** | Wrapped in `try/catch` with `role="alert"` fallback |
| `BH-07` | Sidebar search (description/prefix/auto-expand) & `SELF_REDIRECT` badge | **Verified and resolved** | Confirmed in `SidebarTree.svelte` |
| `BH-08` | `SiteEditor` invalid submit focus, combined `aria-describedby`, `mapping.id` key, focus ring & `role="alert"` | **Verified and resolved** | Confirmed in `SiteEditor.svelte` and Playwright E2E double empty mapping test |
| `BH-09` | `TestUrlPanel` `No Change` badge & copy error alert | **Verified and resolved** | Confirmed in `TestUrlPanel.svelte` |
| `BH-10` | Modal focus rings, copy error alert, scrollable validation box & `role="alert"` | **Verified and resolved** | Confirmed in `ImportExportModal.svelte`, `PermissionsModal.svelte`, `GroupCategoryModal.svelte` |
| `BH-11` | `dialogA11y` ancestor `[hidden]/[inert]/[aria-hidden]` check | **Verified and resolved** | Uses `element.closest('[hidden], [inert], [aria-hidden="true"]')` |
| `BH-12` | Duplicate `.repatho-btn-primary:focus-visible` CSS rule | **Verified and resolved** | Single `outline: 2px solid transparent;` rule retained |
| `BH-13` | `site/index.html` lightbox `aria-hidden` state | **Verified and resolved** | Confirmed live via Playwright: `true` (initial) → `false` (open) → `true` (Escape close) |
| `BH-14` | CI PR manifest checks & privacy doc sync | **Verified and resolved** | Confirmed in `.github/workflows/ci.yml` and privacy files (further grammar/copy sync applied in `PR-05`) |
| `BH-15` | Dev-only `domutils <=4.0.2` via `wxt -> linkedom -> htmlparser2` | **Still present (Upstream)** | Confirmed via `npm.cmd ls` and `npm.cmd audit`; `0` prod vulnerabilities |

**Regressions Discovered in Previous Fixes:** None.  
**Additional Documentation Inaccuracy Corrected in `BUG_HUNTER_REPORT.md` vs Real Suite:** `docs/TESTING.md` previously reported stale counts (`9` unit / `40` tests, `3` integration / `11` tests); now accurately updated to **`9` unit files / `45` tests** and **`3` integration files / `14` tests** (`59` total).

---

## 3. Technical Findings (Pass 2)

| ID | Severity | Category | Affected Component | Root Cause | Implemented Fix | Regression Tests / Validation |
|---|---|---|---|---|---|---|
| `PR-01` | High | Packaging / Release | `wxt.config.ts`, `.output/chrome-mv3/`, `.output/repatho-1.0.0-chrome.zip` | `public/google-store/*.png` (453,367 B of CWS marketing exports) sat inside WXT's `public/` directory and were copied verbatim into the runtime extension bundle and release ZIP (~63% of unpacked size, ~85% of ZIP size) | Added `hooks['build:publicAssets']` in `wxt.config.ts` to exclude `google-store/*` (normalizing `\` to `/` for Windows) without deleting or moving repository assets | Verified `.output/chrome-mv3/google-store` absent; bundle shrunk `718.97 kB → 266.17 kB`; ZIP shrunk `534.02 kB → 81.85 kB`; E2E passed |
| `PR-02` | Medium | Website / UX | `site/index.html` | Chrome Web Store CTA URL hardcoded `?hl=it` on an English (`lang="en"`) website, forcing Italian UI for non-Italian visitors | Removed `?hl=it` to use canonical URL `https://chromewebstore.google.com/detail/repatho/jlomhgopgmgjlfahacohhpbnppiaoifa` | Verified via automated site HTML assertion (`?hl=it` absent) |
| `PR-03` | Medium | Website / SEO | `site/index.html`, `site/privacy.html` | Missing `<link rel="canonical">`, Open Graph (`og:*`), and Twitter Card (`twitter:*`) meta tags | Added canonical URL, `og:*`, and `twitter:*` metadata referencing `https://repatho.haxifi.workers.dev/` and `Promotional-image.png` | Verified via Playwright DOM evaluation (`hasCanonical`, `hasOgTitle`, `hasTwitterCard` all `true`) |
| `PR-04` | Low | Website / Rendering | `site/index.html` | Hero LCP image (`Screenshot-1.png`, 2028×1413) used `decoding="async"`, causing a blank dark frame in Chromium's first paint | Changed hero image attribute to `decoding="sync"` (keeping `decoding="async"` on below-the-fold showcase images) | Re-ran Playwright capture and visually verified instant hero paint in `site-index-dark-1280.png` |
| `PR-05` | Low | Documentation / Copy | `PRIVACY.md`, `site/privacy.md`, `site/privacy.html`, `site/index.html` | Minor sentence defect (`Repatho – Every URL, your destination. is`) and `site/index.html` privacy bullet mentioned only PayPal, omitting the GitHub link | Normalized intro sentence to `Repatho (Every URL, your destination.) is...` across all 3 privacy docs; updated `site/index.html` bullet to mention optional GitHub and PayPal links | Verified consistency across all 4 files and rendered page screenshot |
| `PR-06` | Medium | Code Quality / Error Handling | `src/stores/extensionState.svelte.ts` | `createGroup`, `updateGroup`, `deleteGroup`, `createCategory`, `updateCategory`, `deleteCategory`, `deleteSite`, and permission-denied `saveSiteWithPermission` did not surface `syncResult.errors` | Wired `reportSyncErrors(syncResult)` across all remaining mutation paths and appended sync error details to the permission-denied notice | Verified with `eslint`, `svelte-check`, unit/integration tests, and Chromium E2E |
| `PR-07` | Low | Security / Validation | `src/domain/UrlValidator.ts` | `isValidQueryKey()` rejected whitespace, `=`, `&`, `#`, `?`, but allowed ASCII control characters (`\x00-\x1F`, `\x7F`) | Tightened regex to `/[\x00-\x1F\x7F\s=&#?]/` (with targeted `no-control-regex` disable comment) | Added control-char (`a\u0000b`) assertion in `tests/unit/UrlValidator.test.ts` |
| `PR-08` | Low | UI/UX / Reliability | `entrypoints/options/App.svelte`, `src/components/GroupCategoryModal.svelte` | Delete confirmation cleared `selectedTarget` unconditionally before checking deletion success; empty submit in `GroupCategoryModal` didn't return focus to `#entity-name-input` | Clear `selectedTarget` only when `!ext.errorMessage` after delete completes; focus `#entity-name-input` on empty modal submit | Verified with `eslint`, `svelte-check`, and Chromium E2E delete-site flow |
| `PR-09` | Medium | Documentation | `README.md`, `site/README.md`, `docs/*` (10 files) | Multiple stale claims: missing CWS install option in `README.md`; false "zero duplicate screenshots" note in `site/README.md`; outdated write-cache claim in `docs/CONFIGURATION.md`; `sender.id`-only descriptions instead of `isAuthorizedExtensionSender()`; stale test counts in `docs/TESTING.md`; missing GitHub toolbar icon in `docs/UI_UX_GUIDELINES.md`; outdated `HierarchyService`-only reference in `docs/DOMAIN_MODEL.md`; outdated "private repo" note in `CHROME_WEB_STORE_PUBLICATION_READINESS.md` | Updated all affected documents accurately while preserving historical audit context where appropriate | Verified zero broken links across all 24 tracked Markdown files |

---

## 4. Security Assessment

- **Manifest Permissions (Verified against `.output/chrome-mv3/manifest.json`):**
  - `manifest_version`: `3`
  - `minimum_chrome_version`: `"102"`
  - `permissions`: `["storage", "declarativeNetRequestWithHostAccess"]` — minimal, strictly justified.
  - `optional_host_permissions`: `["http://*/*", "https://*/*"]` — requested per configured source origin (`scheme://hostname/*`) strictly on explicit user action; zero upfront host access.
  - No `host_permissions`, no content scripts, no `web_accessible_resources`, no broad `<all_urls>` / `*://*/*` install permissions.
- **Bundle & Code Security Scan (`.output/chrome-mv3/`):**
  - Scanned all 4 compiled JS files (`background.js` and `chunks/*.js`): `0` occurrences of `eval(`, `new Function(`, or `XMLHttpRequest`.
  - Source scan of `src/` and `entrypoints/`: `0` occurrences of `{@html}`, `innerHTML`, `outerHTML`, `document.write`, `window.open`, `console.*`, `any`, `TODO`, `FIXME`, or `HACK`.
  - All external `target="_blank"` links across `entrypoints/options/App.svelte`, `site/index.html`, and `site/privacy.html` include `rel="noopener noreferrer"`.
- **Internal Message & Untrusted Input Security:**
  - `entrypoints/background.ts` enforces `isAuthorizedExtensionSender()` (checking `runtime.id`, extension origin, URL prefix, and tab context) plus `isValidBackgroundMessage()`.
  - `ConfigurationMigrator.ts` and `UrlValidator.ts` validate untrusted JSON imports, strip runtime-only keys, disallow non-HTTP(S) schemes, credentials, port `0`, backslashes, non-ASCII/control path prefixes, and control/delimiter query key characters.
  - `ImportExportModal.svelte` enforces a 2 MB file size guard, `FileReader.onerror` handling, 25-issue DOM cap, and explicit overwrite confirmation.
- **Privacy & Limited Use Alignment:**
  - Zero telemetry, analytics, ads, or background network requests.
  - All storage keys (`urm_config`, `urm_managed_rule_ids`, `urm_corrupted_backup`, `urm_theme`, extension `repatho-theme`, and site `repatho-site-theme`) accurately disclosed in `PRIVACY.md`, `site/privacy.md`, and `site/privacy.html`.
- **Remaining Compliance Item:** Publisher support email address must be added in the Chrome Web Store Developer Dashboard and Section 7 of `PRIVACY.md`, `site/privacy.md`, and `site/privacy.html` prior to submission. Note that internal compliance verification does **not** guarantee official Google approval.

---

## 5. Dependency & License Assessment

### Security Audits (2026-12-25)
- `npm.cmd audit --omit=dev`: **0 vulnerabilities** across 21 production dependency nodes.
- `npm.cmd audit --json` (full tree including dev/build tools): **5 high entries**, all cascading from a single dev-only transitive package:
  - `wxt@0.21.5` → `linkedom@0.18.15` → `htmlparser2@10.1.0` → `domutils@3.2.2` (`<=4.0.2`, `fixAvailable: false`).
  - `wxt@0.21.5` and `linkedom@0.18.15` are already at their latest published versions; forcing `domutils@4.x` via npm `overrides` would break `htmlparser2@10.1.0` (`domhandler@5` vs `6`, `domelementtype@2` vs `3`).
  - `domutils` is strictly build-time and never bundled into `.output/chrome-mv3/`.

### Outdated Direct Dependencies & Upgrades
- Held safely without CVEs (no unnecessary lockfile churn):
  - `svelte`: `5.61.1` → `5.63.0` (minor)
  - `svelte-check`: `4.8.1` → `4.8.2` (patch)
  - `typescript-eslint`: `8.76.0` → `8.77.0` (minor)
  - `typescript`: `5.9.3` (held intentionally; `typescript-eslint@8.77.0` requires `>=4.8.4 <6.1.0`)
- Zero unused packages removed; zero new dependencies added; `package-lock.json` remains unchanged and consistent.

### License & Deprecation Scan (`package-lock.json`, 323 locked packages)
- **Deprecated packages:** `0`
- **Copyleft (GPL/AGPL/SSPL) or UNKNOWN licenses:** `0`
- **License distribution:** `MIT` (245), `Apache-2.0` (22), `BSD-2-Clause` (21), `ISC` (15), `MPL-2.0` (12), `BSD-3-Clause` (4), `BlueOak-1.0.0` (3), `0BSD` (1)
- **Project license:** `PolyForm-Noncommercial-1.0.0` (`LICENSE`, `package.json`, `site/index.html`, `site/privacy.html`, `README.md`) — consistent across all surfaces.

---

## 6. UI/UX & Accessibility Assessment

### Screens & Viewports Verified Visually in Chromium (Playwright)
- **Options Page** (`1280×800`, Dark & Light): Clean elevation hierarchy, crisp GitHub/PayPal/Theme toolbar alignment, high contrast, `0` horizontal overflow, `0` console errors.
- **Popup** (`348×320`, Dark & Light): Synchronized theme, clean badge/toggle/KPI spacing, `0` horizontal overflow, `0` console errors.
- **Website Landing Page (`site/index.html`)** (`1280×800` Dark & Light, `390×844` Mobile Dark + open drawer): Hero screenshot renders immediately (`decoding="sync"`), theme switch updates `data-theme`, `localStorage`, `meta[name="theme-color"]`, and `aria-pressed`, lightbox toggles `aria-hidden` (`true` → `false` → `true`) and closes on `Escape`, mobile drawer toggles `aria-expanded` and closes on `Escape`, `0` horizontal overflow on desktop & mobile, `0` console errors, `0` page errors, `0` failed local requests.
- **Website Privacy Page (`site/privacy.html`)** (`1280×800` Light, `390×844` Mobile): Inherits theme cleanly from `repatho-site-theme`, readable cards, `0` horizontal overflow, `0` broken anchors.

### Remaining Visual Observation
- `site/resources/screenshots/Screenshot-1.png` (and `docs/images/options-page.png`) capture the Options toolbar prior to commit `fe76113` (before the GitHub icon button was added next to PayPal). They remain accurate for all core features and were intentionally not overwritten without user request; recapture whenever marketing screenshots are refreshed.

---

## 7. Documentation & Product Consistency Matrix

| Subject | Extension | Local Documentation | Website |
|---|---|---|---|
| Features | Verified (`src/`, E2E) | Synchronized (`README.md`, `docs/*.md`) | Synchronized (`site/index.html`) |
| Installation | Verified (`.output/chrome-mv3/`, ZIP) | Synchronized (`README.md`: CWS + Load unpacked) | Synchronized (`site/index.html`: CWS CTA without `?hl=it`) |
| Privacy | Verified (`chrome.storage.local`, `repatho-theme`, zero telemetry) | Synchronized (`PRIVACY.md`, `2026-12-25`) | Synchronized (`site/privacy.md`, `site/privacy.html`, `2026-12-25`) |
| Permissions | Verified (`manifest.json`: least-privilege) | Synchronized (`SECURITY_AND_PERMISSIONS.md`, `CHROME_INTEGRATION.md`, `GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`) | Synchronized (`site/index.html`, `site/privacy.html`) |
| Version info | Verified (`1.0.0`, MV3, Chrome `102+`, Node `26.15.1`) | Synchronized (`package.json`, `.nvmrc`, `README.md`, `DEVELOPMENT_GUIDE.md`) | Accurate (no conflicting version claims) |
| Distribution | Verified (`repatho-1.0.0-chrome.zip`, `81.85 kB`) | Synchronized (`README.md`, `site/README.md`, `CHROME_WEB_STORE_PUBLICATION_READINESS.md`) | Synchronized (`site/index.html` CWS link) |
| Screenshots | Verified (Options/Popup QA captures clean) | Note recorded: pre-GitHub-icon Options captures | Note recorded: `Screenshot-1.png` pre-GitHub-icon; exact `width`/`height` match natural PNG dimensions |
| Repository links | Verified (`github.com/haxifi/repatho-chrome-extension`) | Synchronized (`README.md`, `PRIVACY.md`, `docs/UI_UX_GUIDELINES.md`, `docs/SECURITY_AND_PERMISSIONS.md`) | Synchronized (`site/index.html`, `site/privacy.html`, `site/privacy.md`) |
| Legal information | Verified (`PolyForm-Noncommercial-1.0.0`) | Synchronized (`LICENSE`, `package.json`, `README.md`, `PRIVACY.md`) | Synchronized (`site/index.html`, `site/privacy.html`, `site/privacy.md`) |

**Local Docs & Website Files Updated (17 files):** `README.md`, `PRIVACY.md`, `site/README.md`, `site/privacy.md`, `site/privacy.html`, `site/index.html`, `docs/CONFIGURATION.md`, `docs/CHROME_INTEGRATION.md`, `docs/SECURITY_AND_PERMISSIONS.md`, `docs/TESTING.md`, `docs/UI_UX_GUIDELINES.md`, `docs/DOMAIN_MODEL.md`, `docs/URL_TRANSFORMATION.md`, `docs/DEVELOPMENT_GUIDE.md`, `docs/REQUIREMENTS_TRACEABILITY.md`, `docs/GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`, `docs/audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md`.  
**Broken Markdown Links:** `0` across all `24` tracked `.md` files.  
**Broken Local Website Asset Refs:** `0` across `site/index.html` and `site/privacy.html`.  
**Deployment:** None performed (website changes remain strictly on the Git branch).

---

## 8. Test & Build Results

All commands executed locally on Windows with Node.js `v26.15.1` (`npm.cmd`):

| Check | Command | Outcome | Details |
|---|---|---|---|
| ESLint | `npm.cmd run lint` | **Passed** | `0` errors, `0` warnings |
| TypeScript / Svelte | `npm.cmd run typecheck` | **Passed** | `svelte-check found 0 errors and 0 warnings` |
| Unit & Integration Tests | `npm.cmd test` | **Passed** | `12` test files, `59` tests (`9` unit / `45` tests + `3` integration / `14` tests) in `984ms` |
| Production Build | `npm.cmd run build` | **Passed** | `.output/chrome-mv3/` — `266.17 kB` total (`google-store/` excluded) |
| Release ZIP | `npm.cmd run build:zip` | **Passed** | `.output/repatho-1.0.0-chrome.zip` — `81.85 kB` |
| E2E (Chromium) | `npm.cmd run test:e2e` | **Passed** | `1/1` full lifecycle test passed in `14.4s` (`15.3s` total) |
| Manifest V3 & Site Refs | Inline Node check matching `ci.yml` | **Passed** | MV3 valid, zero broad upfront host permissions, `google-store` excluded, `0` broken site refs |
| Bundle Security Scan | Inline Node regex scan | **Passed** | `4` JS files scanned: `0` `eval(`, `new Function(`, `XMLHttpRequest` |
| Markdown Link Check | Inline Node scan across tracked `*.md` | **Passed** | `24` files checked, `0` broken local links |
| Prod Dependency Audit | `npm.cmd audit --omit=dev` | **Passed** | `0` vulnerabilities |
| Full Dependency Audit | `npm.cmd audit --json` | **Dev-only finding** | `5` high entries via `wxt -> linkedom -> htmlparser2 -> domutils@3.2.2` (`fixAvailable: false`) |
| License / Deprecation Scan | Inline Node scan of `package-lock.json` | **Passed** | `323` packages, `0` deprecated, `0` copyleft/unknown |
| Website & Extension Visual QA | Playwright scripts (local HTTP + unpacked ext) | **Passed** | `0` console/page/request errors, `0` horizontal overflow across desktop/mobile & dark/light themes |
| External Live URL Checks | Chrome Web Store, GitHub, PayPal, Cloudflare | **Not executed** | Not fetched over the network during this local audit |

---

## 9. Remaining Issues

| ID | Severity | Description | Impact | Reason Unresolved | Recommended Next Action |
|---|---|---|---|---|---|
| `BH-15` | High *(Dev-only)* | `domutils@3.2.2` advisories via `wxt@0.21.5 -> linkedom@0.18.15 -> htmlparser2@10.1.0` | Build/dev tree only; `0` runtime exposure (`domutils` not bundled) | Upstream `linkedom@0.18.15` requires `htmlparser2@^10.1.0`; overriding `domutils` to `4.x` breaks `domhandler`/`domelementtype` major versions | Re-audit and upgrade once upstream `linkedom`/`wxt` moves to `htmlparser2 >=11` |
| `CWS-EMAIL` | Medium *(Release gate)* | Placeholder `[MAINTAINER ACTION REQUIRED]` support contact email in Section 7 of privacy documents | Required for Chrome Web Store Developer Dashboard submission | Requires publisher-supplied monitored email address | Populate email in `PRIVACY.md`, `site/privacy.md`, `site/privacy.html`, and CWS Dashboard |
| `ASSET-REFRESH` | Low | `site/resources/screenshots/Screenshot-1.png` and `docs/images/options-page.png` predate the GitHub icon button (`fe76113`) | Cosmetic only; all core features remain accurate | Avoided overwriting canonical screenshots without explicit request | Optionally refresh screenshots during next release cycle (`UPDATE_SCREENSHOTS=1` for docs) |
| `DEPS-MINOR` | Low | Non-security updates available: `svelte 5.63.0`, `svelte-check 4.8.2`, `typescript-eslint 8.77.0` | None (`0` CVEs) | Intentionally held to minimize unrelated lockfile churn | Update during routine maintenance |
| `QA-EXT-URLS` | Low | Live HTTP reachability of external URLs (Chrome Web Store, GitHub, PayPal, Cloudflare Pages) | Unverified live status codes in this run | Local/offline QA environment | Spot-check links in browser before release / after merging to `main` |

---

## 10. Final Production Readiness Assessment

**Conclusion: Ready with documented limitations.**

The Repatho extension package (`.output/repatho-1.0.0-chrome.zip`, `81.85 kB`), core runtime behavior, Manifest V3 security posture, dark/light themes, accessibility, automated tests (`59/59` Vitest + `1/1` Chromium E2E), local documentation, and static website source code are thoroughly verified, synchronized, and free of critical or high-severity runtime defects. Addressing the single publisher metadata prerequisite (support email) and monitoring the upstream dev-only `domutils` advisory complete the release path.

---

## 11. Final Remediation - 2026-12-25

Targeted follow-up remediation executed on `fix/bug-hunter-comprehensive-audit` (starting from commit `35945f80cc6376afb3dfe96269dcf55e242ac29b`), preserving all prior findings and historical baselines above.

### Summary Table

| ID | Category | Original Problem | Final Status | Summary |
|---|---|---|---|---|
| `BH-15` | Dependencies / Security | `domutils@3.2.2` advisories (`wxt -> linkedom -> htmlparser2 -> domutils`) | **DEFERRED** | Upstream `wxt@0.21.5`, `linkedom@0.18.15`, and `htmlparser2@^10.1.0` have no compatible patched version (`fixAvailable: false`). Forcing `domutils@4.x` breaks `domhandler`/`domelementtype` major versions. `0` prod vulnerabilities. |
| `CWS-EMAIL` | Release Gate / Owner Input | Missing publisher support email placeholder | **BLOCKED** | No authoritative public support email exists in repository config or docs. Git commit author emails were intentionally NOT used. Placeholder preserved; owner input required across 9 files. |
| `ASSET-REFRESH` | Screenshots / Visual Docs | `Screenshot-1.png`, `docs/images/options-page.png`, `640x400-1.png`, `1400x560.png` predated the GitHub icon | **FIXED** | Refreshed all 4 Options screenshots (plus `docs/images/popup.png`) directly from the live built extension in Chromium; `public/google-store/*.png` verified 24-bit RGB (no alpha) and excluded from the runtime bundle/ZIP. |
| `DEPS-MINOR` | Dependencies / Maintenance | Outdated `svelte`, `svelte-check`, `typescript-eslint` | **PARTIALLY FIXED** | Upgraded `svelte-check` (`4.8.1 → ^4.8.2`) and `typescript-eslint` (`8.76.0 → ^8.77.0`) cleanly. Held and exact-pinned `svelte` at `5.61.1` because `5.63.0` introduced new deprecation warnings (`const_tag_deprecated`, `action_deprecated`) across 5 components. |
| `QA-EXT-URLS` | External Verification | Live external URLs unverified | **PARTIALLY FIXED** | Verified `15/16` real external URLs return HTTP `200 OK` (including Chrome Web Store, GitHub, Cloudflare site, privacy URL, OG image, PolyForm license, and 10 Chrome docs). Updated 1 redirected doc URL (`user_data/` → `user-data-faq`). PayPal donation URL returned HTTP `403` to automated non-browser `fetch()` (expected WAF/bot protection; requires manual browser spot-check). |

### Detailed Item Records

#### `BH-15` — Upstream Dev-Only `domutils@3.2.2` Advisory
- **Original Problem:** Full `npm.cmd audit` reports 5 High entries cascading from `domutils@3.2.2` (`GHSA-42h4-gpjh-8xhf` High, `GHSA-67qx-9g9r-35qr` High, `GHSA-qx47-vpjg-465w` Moderate, `GHSA-f3vc-4w2g-4762` Moderate, `GHSA-5pwf-qwq7-cwxj` Moderate, `GHSA-pvqx-4ghw-x6gp` Moderate; affected range `<=4.0.2`).
- **Affected Path:** `@wxt-dev/module-svelte@2.0.5` → `wxt@0.21.5` → `linkedom@0.18.15` → `htmlparser2@10.1.0` → `domutils@3.2.2`.
- **Root Cause & Compatibility Check:** `wxt@0.21.5`, `@wxt-dev/module-svelte@2.0.5`, and `linkedom@0.18.15` are already at their latest published versions. `linkedom@0.18.15` requires `htmlparser2@^10.1.0`, which depends on `domutils@^3.2.2`, `domhandler@^5.0.3`, `domelementtype@^2.3.0`, and `entities@^7.0.1`. Both `htmlparser2@11/12` and `domutils@4.1.2` bump to `domhandler@^6.0.0`, `domelementtype@^3.0.0`, and `entities@^8.0.0`.
- **Files Changed:** None (no unsafe `overrides` added).
- **Validation:** `npm.cmd audit --omit=dev` → `0 vulnerabilities`; `npm.cmd audit` → reproduces the 5 High dev-only entries (`fixAvailable: false`). `domutils` is never bundled into `.output/chrome-mv3/` or `.output/repatho-1.0.0-chrome.zip`.
- **Final Status:** **DEFERRED** (explicitly open awaiting upstream `linkedom`/`wxt` upgrade to `htmlparser2 >=11`).

#### `CWS-EMAIL` — Publisher Support Email Placeholder
- **Original Problem:** Placeholder support email required prior to Chrome Web Store publication.
- **Root Cause:** No authoritative public support email is declared in repository configuration or docs; Git commit author emails must not be assumed to be public support addresses.
- **Affected Locations Preserved:**
  - `PRIVACY.md:54`
  - `site/privacy.md:71`
  - `site/privacy.html:314`
  - `site/README.md:51`
  - `docs/CHROME_WEB_STORE_RELEASE_CHECKLIST.md:23`
  - `docs/GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md:99`
  - `docs/audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md:84,85,107`
  - `BUG_HUNTER_REPORT.md:243`
  - `PRODUCTION_READINESS_REPORT.md`
- **Files Changed:** None (placeholder preserved cleanly pending owner input).
- **Final Status:** **BLOCKED** (requires publisher-supplied monitored email address before CWS submission).

#### `ASSET-REFRESH` — Outdated Options Screenshots
- **Original Problem:** `site/resources/screenshots/Screenshot-1.png`, `docs/images/options-page.png`, `public/google-store/640x400-1.png`, and `public/google-store/1400x560.png` predated the GitHub icon button added next to PayPal. (`Screenshot-2..4.png`, `640x400-2..4.png`, and `440x280.png` do not show the Options toolbar and remain current.)
- **Root Cause:** Screenshots were captured before commit `fe76113`.
- **Files Changed:**
  - `site/resources/screenshots/Screenshot-1.png` (`2028×1413`, 8-bit RGBA, `377,566 B` — real `MyCompany / Develop / Portal application` view, `1 active rule(s)`, `Permissions (1)`, GitHub + PayPal icons visible)
  - `public/google-store/640x400-1.png` (`640×400`, 24-bit RGB `colorType=2`, no alpha, `39,638 B`)
  - `public/google-store/1400x560.png` (`1400×560`, 24-bit RGB `colorType=2`, no alpha, `127,889 B` — framed dark-blue backdrop)
  - `docs/images/options-page.png` (`1280×1267`, 24-bit RGB `colorType=2`, `110,941 B` — refreshed via `UPDATE_SCREENSHOTS=1 npm.cmd run test:e2e`)
  - `docs/images/popup.png` (`348×286`, 24-bit RGB `colorType=2`, `15,518 B` — refreshed via `UPDATE_SCREENSHOTS=1 npm.cmd run test:e2e`)
- **Validation:** Visually inspected every updated PNG, confirmed exact dimensions & `colorType=2` (no alpha) on Chrome Web Store assets, confirmed `.output/chrome-mv3/google-store` absent and ZIP strictly contains the 13 runtime files, confirmed `0` broken local site refs and `0` broken relative Markdown links across all 25 tracked `.md` files.
- **Final Status:** **FIXED**.

#### `DEPS-MINOR` — Safe Minor Dependency Updates
- **Original Problem:** `svelte` (`5.61.1 → 5.63.0`), `svelte-check` (`4.8.1 → 4.8.2`), and `typescript-eslint` (`8.76.0 → 8.77.0`) had newer versions available.
- **Evaluation:**
  - `svelte-check@4.8.2`: compatible (`svelte ^4 || ^5`, `typescript ^5 || ^6 || ^7.1`) — **upgraded**.
  - `typescript-eslint@8.77.0`: compatible (`eslint ^8.57 || ^9 || ^10`, `typescript >=4.8.4 <6.1.0`) — **upgraded**.
  - `svelte@5.63.0`: introduced deprecation warnings (`const_tag_deprecated` in `SidebarTree.svelte` and `action_deprecated` in `ConfirmDialog.svelte`, `GroupCategoryModal.svelte`, `ImportExportModal.svelte`, `PermissionsModal.svelte`) requiring multi-component syntax migration — **held & pinned at `5.61.1`** to keep zero warnings without speculative refactoring.
- **Files Changed:** `package.json`, `package-lock.json`.
- **Validation:** `eslint .` (`0` errors), `svelte-check` (`0` errors, `0` warnings), `vitest run` (`59/59` passed), `wxt build` (`266.17 kB`), `wxt zip` (`81.85 kB`), `playwright test` (`1/1` passed), `npm.cmd audit --omit=dev` (`0` vulnerabilities).
- **Final Status:** **PARTIALLY FIXED** (`svelte-check` and `typescript-eslint` updated; `svelte` intentionally held/pinned at `5.61.1` pending dedicated `{@attach}`/`$derived` migration).

#### `QA-EXT-URLS` — External URL Reachability
- **Method:** Read-only Node `fetch()` with redirect following and browser User-Agent across all extracted public HTTP/HTTPS URLs (excluding local/example/match-pattern literals).
- **Results:**
  - `200 OK` — `https://chromewebstore.google.com/detail/repatho/jlomhgopgmgjlfahacohhpbnppiaoifa` (redirected to `?ucbcb=1`)
  - `200 OK` — `https://github.com/haxifi/repatho-chrome-extension` (no redirect)
  - `200 OK` — `https://repatho.haxifi.workers.dev/` (no redirect)
  - `200 OK` — `https://repatho.haxifi.workers.dev/privacy.html` (redirected cleanly to `/privacy`)
  - `200 OK` — `https://repatho.haxifi.workers.dev/resources/screenshots/Promotional-image.png` (no redirect)
  - `200 OK` — `https://polyformproject.org/licenses/noncommercial/1.0.0` (no redirect)
  - `200 OK` — `https://polyformproject.org/licenses/noncommercial/1.0.0.txt` (no redirect)
  - `200 OK` — all 10 `https://developer.chrome.com/docs/...` URLs (updated redirected `user_data/` link in `docs/audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md` to canonical `.../program-policies/user-data-faq`)
  - `403` — `https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86` (PayPal WAF/bot protection against automated non-browser clients; not bypassed — requires manual browser spot-check)
- **Files Changed:** `docs/audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md`.
- **Final Status:** **PARTIALLY FIXED** (15/16 public URLs verified `200 OK`; PayPal returned `403` to automated `fetch()` and remains pending manual browser check).

### Final Validation Pipeline Comparison

| Check | Previous Baseline | Final Remediation Result |
|---|---|---|
| `npm.cmd run lint` | 0 errors, 0 warnings | **Passed** (0 errors, 0 warnings) |
| `npm.cmd run typecheck` | 0 errors, 0 warnings | **Passed** (0 errors, 0 warnings) |
| `npm.cmd test` | 12 files, 59 passed | **Passed** (12 files, 59 passed, `927ms`) |
| `npm.cmd run build` | Passed (`266.17 kB`) | **Passed** (`266.17 kB`, `google-store/` absent) |
| `npm.cmd run build:zip` | Passed (`81.85 kB`) | **Passed** (`81.85 kB`, 13 runtime files only) |
| `npm.cmd run test:e2e` | 1/1 passed | **Passed** (1/1 passed in Chromium, `23.3s` / `24.0s` total, with `UPDATE_SCREENSHOTS=1`) |
| `npm.cmd audit --omit=dev` | 0 vulnerabilities | **Passed** (0 vulnerabilities) |
| `npm.cmd audit` (full dev tree) | 5 High entries (`BH-15`) | **5 High entries** (unchanged upstream dev-only `domutils@3.2.2`, `fixAvailable: false`) |
| Site & Markdown link check | 24 `.md` files, 0 broken | **Passed** (`25` `.md` files, `0` broken; `0` broken local site refs) |
| Consistency check | Synchronized | **Verified** (`PolyForm-Noncommercial-1.0.0`, GitHub/PayPal/CWS URLs, canonical/OG tags, MV3 permissions) |

### Updated Final Assessment

**Status: Production ready with documented limitations.**  
All safely remediable code, packaging, screenshot, and documentation items are complete and verified. Publication to the Chrome Web Store remains gated solely by the owner-supplied support email (`CWS-EMAIL`) and manual browser confirmation of the PayPal link (`QA-EXT-URLS`), while `BH-15` awaits upstream `linkedom`/`wxt` updates and `svelte@5.63.0` awaits an optional deprecation migration.

