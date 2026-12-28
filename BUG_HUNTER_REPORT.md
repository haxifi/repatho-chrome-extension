# Repatho — Bug Hunter, Code Audit & Remediation Report

**Audit Date:** 2026-12-25  
**Repository:** `https://github.com/haxifi/repatho-chrome-extension`  
**Branch:** `fix/bug-hunter-comprehensive-audit` (branched from `main` at `fe76113`)  
**Scope:** Extension domain/application/infrastructure layers, Svelte 5 UI components, entrypoints (`background`, `options`, `popup`), styles/themes, static marketing/privacy site (`site/`), CI/CD workflows (`.github/workflows/`), dependencies/supply chain, Manifest V3 security/CWS compliance, and automated tests.

---

## Executive Summary

Repatho demonstrates a **strong, well-structured architecture** with clean domain separation (`src/domain` free of browser/application dependencies), strict TypeScript configuration, minimal Manifest V3 permissions (`storage`, `declarativeNetRequestWithHostAccess`, `optional_host_permissions`), zero unsafe DOM sinks (`{@html`, `innerHTML`, `eval`, `new Function`), zero runtime telemetry, and solid prior audit remediation.

This comprehensive audit still uncovered **14 concrete, actionable issues** across functional edge cases, concurrency/error surfacing, UI/UX & accessibility, CSS duplication, CI enforcement, and privacy documentation synchronization, plus **1 upstream dev-only transitive security advisory** (`domutils <=4.0.2` via `wxt -> linkedom -> htmlparser2`).

**Key Improvements Implemented:**
- Rejected backslashes (`\`) in `matchPathPrefix` to prevent silently non-matching Chrome DNR rules.
- Fixed `DynamicRulesManager` reporting `appliedRuleCount: 0` when hitting Chrome dynamic/regex rule limits while prior rules remained active.
- Hardened `extensionState.svelte.ts` and `theme.svelte.ts` against stale async reload overwrites and silent DNR sync error masking.
- Improved keyboard navigation, screen-reader announcements, clipboard error feedback, invalid-form focus management, sidebar search filtering (including descriptions, path prefixes, and collapsed branches), and `SELF_REDIRECT` status badging.
- Eliminated duplicate CSS focus rules, cleaned up an unmounted timer leak, enforced broad host-permission checks on pull requests in CI, and synchronized privacy documentation across `PRIVACY.md`, `site/privacy.md`, and `site/privacy.html`.
- Added **6 new automated unit and integration tests** (`53 -> 59` Vitest tests, all passing alongside Playwright Chromium E2E, `eslint`, `svelte-check`, `wxt build`, and `wxt zip`).

---

## Findings

### Summary Table

| ID | Severity | Category | Affected File(s) | Status |
|---|---|---|---|---|
| `BH-01` | Medium | Functional | `src/domain/UrlValidator.ts` | Fixed |
| `BH-02` | Medium | Functional | `src/infrastructure/chrome/DynamicRulesManager.ts` | Fixed |
| `BH-03` | Medium | Functional / Code Quality | `src/stores/extensionState.svelte.ts` | Fixed |
| `BH-04` | Medium | Code Quality / Functional | `src/stores/theme.svelte.ts` | Fixed |
| `BH-05` | Low | Code Quality / UI/UX | `entrypoints/options/App.svelte`, `src/stores/extensionState.svelte.ts` | Fixed |
| `BH-06` | Low | Code Quality / UI/UX | `entrypoints/popup/App.svelte` | Fixed |
| `BH-07` | Medium | UI/UX / Functional | `src/components/SidebarTree.svelte` | Fixed |
| `BH-08` | Medium | UI/UX / Accessibility | `src/components/SiteEditor.svelte` | Fixed |
| `BH-09` | Medium | UI/UX / Accessibility | `src/components/TestUrlPanel.svelte` | Fixed |
| `BH-10` | Medium | UI/UX / Accessibility | `src/components/ImportExportModal.svelte`, `src/components/PermissionsModal.svelte`, `src/components/GroupCategoryModal.svelte` | Fixed |
| `BH-11` | Low | Accessibility | `src/utils/dialogA11y.ts` | Fixed |
| `BH-12` | Low | Code Quality | `src/assets/tailwind.css` | Fixed |
| `BH-13` | Low | Accessibility | `site/index.html` | Fixed |
| `BH-14` | Low | Security / CI & Docs | `.github/workflows/ci.yml`, `PRIVACY.md`, `site/privacy.md`, `site/privacy.html` | Fixed |
| `BH-15` | High (Dev-only) | Dependencies / Security | `package-lock.json` (`wxt -> linkedom -> htmlparser2 -> domutils`) | Open (Upstream) |

---

### Detailed Findings

#### `BH-01` — Backslashes accepted in `matchPathPrefix` produce silently broken DNR rules
- **Severity:** Medium
- **Category:** Functional
- **Affected File:** `src/domain/UrlValidator.ts` (`validateAndNormalizePathPrefix`)
- **Root Cause:** `validateAndNormalizePathPrefix()` allowed printable ASCII backslashes (`\`). WHATWG URL parsing normalizes `\` to `/` in `http:`/`https:` pathnames, whereas `buildExactOriginRegexFilter()` escapes `\` literally (`\\`), resulting in a rule that can never match real browser navigation URLs or `URL.pathname`.
- **Applied Fix:** Reject any `matchPathPrefix` containing `\` with error code `PATH_PREFIX_BACKSLASH` and a clear user-facing message.
- **Validation:** Added unit tests in `tests/unit/UrlValidator.test.ts` and `tests/unit/AuditRegressions.test.ts`.

#### `BH-02` — Rule limit overflow reports `appliedRuleCount: 0` instead of active rule count
- **Severity:** Medium
- **Category:** Functional
- **Affected File:** `src/infrastructure/chrome/DynamicRulesManager.ts` (`executeSync`)
- **Root Cause:** Limit checks for `MAX_NUMBER_OF_DYNAMIC_RULES` and `MAX_NUMBER_OF_REGEX_RULES` returned early with `appliedRuleCount: 0` before calling `getDynamicRules()`, even though previously registered managed rules remained active in Chrome.
- **Applied Fix:** Inspect existing dynamic rules and tracked managed IDs before evaluating rule-count limits, and return `existingManagedRules.length` when a limit error aborts updates.
- **Validation:** Added integration test in `tests/integration/AuditRegressions.test.ts` asserting `appliedRuleCount === 1` when an existing rule remains active after exceeding `MAX_NUMBER_OF_REGEX_RULES`.

#### `BH-03` — Sync errors masked by success notices & external storage reload race condition
- **Severity:** Medium
- **Category:** Functional / Code Quality
- **Affected File:** `src/stores/extensionState.svelte.ts`
- **Root Cause:**
  1. `setGlobalEnabled`, `saveSiteWithPermission`, `toggleSiteEnabled`, `requestSitePermission`, `revokeOriginPermission`, and `applyImport` emitted green success notifications even when `syncResult.errors.length > 0`.
  2. `loadAll()` and `handleStorageChanged` (`chrome.storage.onChanged`) lacked a monotonic version guard, allowing a slower older async load to overwrite a newer local or external configuration update.
- **Applied Fix:** Added `reportSyncErrors(syncResult)` to display a warning notice when DNR synchronization reports errors, and introduced `configLoadVersion` (incremented in `loadAll()`, `runConfigWrite()`, and external reload starts) to discard stale async configuration reads.
- **Validation:** Verified with `svelte-check`, `eslint`, unit/integration tests, and Chromium E2E lifecycle test.

#### `BH-04` — In-flight theme load could overwrite live cross-tab theme updates
- **Severity:** Medium
- **Category:** Code Quality / Functional
- **Affected File:** `src/stores/theme.svelte.ts`
- **Root Cause:** `handleChromeStorageChanged` and `handleWindowStorage` updated `theme` without setting `explicitUserChange = true`, so a delayed `loadFromStorage()` resolution on mount could revert the UI back to a stale value.
- **Applied Fix:** Set `explicitUserChange = true` in both external storage listeners.
- **Validation:** Verified with `ThemeStorage.test.ts`, `svelte-check`, `eslint`, and Chromium E2E theme sync/restart checks.

#### `BH-05` — Uncleaned announcement timer & non-dismissible error banner in Options
- **Severity:** Low
- **Category:** Code Quality / UI/UX
- **Affected Files:** `entrypoints/options/App.svelte`, `src/stores/extensionState.svelte.ts`
- **Root Cause:** `themeAnnouncementTimer` was not cleared during `onMount` teardown, and `ext.errorMessage` lacked a user dismiss control unlike `ext.statusNotice`.
- **Applied Fix:** Cleared `themeAnnouncementTimer` in `onMount` cleanup, exposed `clearError()` on `extensionState`, and added an accessible dismiss button (`aria-label="Dismiss error"`) with `focus-visible` styling to the error banner.
- **Validation:** Verified with `svelte-check`, `eslint`, production build, and Playwright E2E test.

#### `BH-06` — Unhandled rejection risk in popup `openOptions()`
- **Severity:** Low
- **Category:** Code Quality / UI/UX
- **Affected File:** `entrypoints/popup/App.svelte`
- **Root Cause:** `chrome.runtime.openOptionsPage()` had no `try/catch` error handling in restricted contexts.
- **Applied Fix:** Wrapped `openOptions()` in `try/catch` and surfaced an inline `role="alert"` message on failure.
- **Validation:** Verified with `svelte-check`, `eslint`, production build, and Playwright E2E test.

#### `BH-07` — Sidebar search omissions, hidden collapsed matches & `SELF_REDIRECT` badge gap
- **Severity:** Medium
- **Category:** UI/UX / Functional
- **Affected File:** `src/components/SidebarTree.svelte`
- **Root Cause:**
  1. Filtering did not match `group.description` or `site.matchPathPrefix`.
  2. Active search queries left collapsed groups/categories closed, hiding matching items.
  3. `siteStatusBadge()` only checked `REDIRECT_LOOP` and `DUPLICATE_SOURCE`, omitting `SELF_REDIRECT` conflicts.
- **Applied Fix:** Extended search matching to `group.description` and `site.matchPathPrefix`, auto-expanded matching branches while `searchQuery.trim().length > 0` (without mutating persisted collapse sets), and checked `c.code !== 'CHAIN_WARNING'` consistently with `popup/App.svelte`.
- **Validation:** Verified with `svelte-check`, `eslint`, production build, and Playwright E2E test.

#### `BH-08` — Site editor validation focus, ARIA descriptions, row keying & focus ring
- **Severity:** Medium
- **Category:** UI/UX / Accessibility
- **Affected File:** `src/components/SiteEditor.svelte`
- **Root Cause:**
  1. Submitting an invalid form revealed inline errors without moving focus to the first invalid control.
  2. `aria-describedby` replaced help text IDs with error IDs instead of referencing both.
  3. Query mapping rows keyed by `` `${idx}-${mapping.id}` `` forced remounts of subsequent rows on deletion.
  4. `grant-permission-btn` lacked explicit `focus-visible` ring styles; query mapping/removal error blocks lacked `role="alert"`.
- **Applied Fix:** Used `await tick()` on invalid submit to focus the first `[aria-invalid="true"]` element, combined help and error IDs in `aria-describedby`, keyed query mapping rows by stable `mapping.id`, added `focus-visible` ring styling to `grant-permission-btn`, and wrapped list error messages with `role="alert"`.
- **Validation:** Verified with `svelte-check`, `eslint`, and Playwright E2E (including double empty `+ Add Mapping` clicks).

#### `BH-09` — Test URL Simulator misleading badge on non-redirected match & silent copy failure
- **Severity:** Medium
- **Category:** UI/UX / Accessibility
- **Affected File:** `src/components/TestUrlPanel.svelte`
- **Root Cause:** Matched results with `redirected === false` still displayed `Will Redirect` instead of `No Change` (and hid `reason`), and clipboard write failures gave no visible feedback.
- **Applied Fix:** Added explicit `No Change` badge state + reason text when `!result.transformResult.redirected`, and surfaced an inline `role="alert"` message when clipboard copy fails.
- **Validation:** Verified with `svelte-check`, `eslint`, and Playwright E2E simulator check.

#### `BH-10` — Modal focus indicators, copy error feedback & scrollable validation error container
- **Severity:** Medium
- **Category:** UI/UX / Accessibility
- **Affected Files:** `src/components/ImportExportModal.svelte`, `src/components/PermissionsModal.svelte`, `src/components/GroupCategoryModal.svelte`
- **Root Cause:** Modal `Close` buttons and `apply-import-btn` lacked explicit `focus-visible` rings; `ImportExportModal` ignored clipboard write failures and lacked `aria-live` / scroll bounds on `#import-validation-errors`; `GroupCategoryModal` inline error lacked `role="alert"`.
- **Applied Fix:** Added `focus-visible` ring classes across all three modals, added `copyExportError` feedback, added `role="status" aria-live="polite" max-h-40 overflow-y-auto` to `#import-validation-errors`, and added `role="alert"` to `#entity-name-error`.
- **Validation:** Verified with `svelte-check`, `eslint`, and Playwright E2E modal `Escape` & import/export flows.

#### `BH-11` — Modal focus trap did not exclude elements inside hidden/inert ancestors
- **Severity:** Low
- **Category:** Accessibility
- **Affected File:** `src/utils/dialogA11y.ts` (`isVisibleFocusable`)
- **Root Cause:** Only attributes on the candidate element itself were checked, missing ancestor `[hidden]`, `[inert]`, or `[aria-hidden="true"]`.
- **Applied Fix:** Replaced self-only `aria-hidden` check with `element.closest('[hidden], [inert], [aria-hidden="true"]')`.
- **Validation:** Verified with `svelte-check`, `eslint`, and Playwright E2E dialog keyboard interactions.

#### `BH-12` — Duplicate `.repatho-btn-primary:focus-visible` CSS rule
- **Severity:** Low
- **Category:** Code Quality
- **Affected File:** `src/assets/tailwind.css`
- **Root Cause:** Two consecutive `.repatho-btn-primary:focus-visible` blocks existed, with the second overriding `outline: 2px solid transparent;` with `outline: none;`.
- **Applied Fix:** Removed the duplicate rule, retaining `outline: 2px solid transparent;` for better compatibility with Windows High Contrast / `forced-colors`.
- **Validation:** Verified production CSS build via `wxt build`.

#### `BH-13` — Static site lightbox missing `aria-hidden` state management
- **Severity:** Low
- **Category:** Accessibility
- **Affected File:** `site/index.html`
- **Root Cause:** `#imageLightbox` rendered with `role="dialog" aria-modal="true"` without `aria-hidden="true"` when closed.
- **Applied Fix:** Added initial `aria-hidden="true"` and toggled it between `"false"` and `"true"` in open/close handlers.
- **Validation:** Verified with static site asset validation script.

#### `BH-14` — CI manifest checks skipped on PRs & privacy doc sync drift
- **Severity:** Low
- **Category:** Security / CI & Documentation
- **Affected Files:** `.github/workflows/ci.yml`, `PRIVACY.md`, `site/privacy.md`, `site/privacy.html`
- **Root Cause:**
  1. Manifest V3 validation in `ci.yml` only ran on pushes to `main` rather than pull requests, and did not explicitly fail on unexpected broad host permissions (`<all_urls>`, `http://*/*`, `https://*/*`, `*://*/*`).
  2. `PRIVACY.md`, `site/privacy.md`, and `site/privacy.html` did not yet disclose the newly added optional GitHub repository link in the Options toolbar and still showed `2026-12-18`.
- **Applied Fix:** Enabled Manifest V3 validation on PRs and added broad-host-permission assertions in `ci.yml`; updated and synchronized all three privacy documents to `2026-12-25` with disclosure of the user-initiated GitHub repository link.
- **Validation:** Executed the updated Manifest V3 + static site validation script locally — passed cleanly.

#### `BH-15` — Transitive dev-only vulnerability in `domutils <=4.0.2` (Unresolved Upstream)
- **Severity:** High *(Dev/Build-time only — 0 production vulnerabilities)*
- **Category:** Dependencies / Security
- **Affected Path:** `wxt@0.21.5` → `linkedom@0.18.15` → `htmlparser2@10.1.0` → `domutils@3.2.2`
- **Root Cause:** Advisories `GHSA-42h4-gpjh-8xhf` (High, CWE-407), `GHSA-67qx-9g9r-35qr` (High, CWE-770), plus four Moderate advisories (`GHSA-qx47-vpjg-465w`, `GHSA-f3vc-4w2g-4762`, `GHSA-5pwf-qwq7-cwxj`, `GHSA-pvqx-4ghw-x6gp`) affect `domutils <=4.0.2`. Both `wxt@0.21.5` and `linkedom@0.18.15` are already at their latest published versions; `linkedom@0.18.15` requires `htmlparser2@^10.1.0`, which pins `domutils@^3.2.2` (`domhandler@^5.0.3`, `domelementtype@^2.3.0`). Meanwhile, `linkedom`'s `css-select@7.0.0` dependency already resolves `domutils@4.1.2`.
- **Applied Fix:** None — forcing `domutils@4.x` via npm `overrides` into `htmlparser2@10.1.0` would introduce an incompatible major-version mismatch across `domhandler` (`5.x` vs `6.x`) and `domelementtype` (`2.x` vs `3.x`). Because `domutils` is **never bundled** into `.output/chrome-mv3/` (`npm audit --omit=dev` reports **0 vulnerabilities**), holding safely until upstream `linkedom`/`wxt` upgrades to `htmlparser2 >=11` is the safest option.
- **Validation:** Verified with `npm.cmd audit --omit=dev` (0 vulnerabilities) and `npm.cmd ls wxt linkedom htmlparser2 domutils --all`.

---

## Dependency Audit

### Security Scans (2026-12-25)

| Scan | Command | Result |
|---|---|---|
| Production dependencies | `npm.cmd audit --omit=dev` | **0 vulnerabilities** (21 prod dependency nodes) |
| Full dependency tree | `npm.cmd audit --json` | **5 high entries**, all cascading from dev-only `domutils@3.2.2` (`wxt -> linkedom -> htmlparser2 -> domutils`); `fixAvailable: false` |

### Outdated Direct Dependencies (`npm.cmd outdated`)

| Package | Installed | Wanted | Latest | Action |
|---|---:|---:|---:|---|
| `svelte` | `5.61.1` | `5.63.0` | `5.63.0` | Held (no CVEs; optional minor bump) |
| `svelte-check` | `4.8.1` | `4.8.2` | `4.8.2` | Held (no CVEs; optional patch bump) |
| `typescript-eslint` | `8.76.0` | `8.77.0` | `8.77.0` | Held (no CVEs; optional minor bump) |
| `typescript` | `5.9.3` | `5.9.3` | `7.1.2` | Held (`typescript-eslint@8.77.0` requires `>=4.8.4 <6.1.0`) |

All other direct dependencies (`@wxt-dev/module-svelte`, `wxt`, `tailwindcss`, `@tailwindcss/vite`, `@types/chrome`, `@types/node`, `eslint`, `@eslint/js`, `eslint-plugin-svelte`, `vitest`, `@playwright/test`) are current.

**Supply Chain & Manifest Check:**
- Zero unused dependencies removed or added.
- Lockfile (`package-lock.json`) remains unchanged and consistent with `package.json`.
- Zero remote scripts, `eval()`, `new Function()`, `{@html}`, `innerHTML`, `window.open()`, or analytics SDKs detected in `src/` or `entrypoints/`.
- All external `target="_blank"` links across `entrypoints/options/App.svelte`, `site/index.html`, and `site/privacy.html` include `rel="noopener noreferrer"`.

---

## Test Results

All checks executed on Node.js `v26.15.1` (Windows PowerShell via `npm.cmd`):

| Check | Command | Result |
|---|---|---|
| Linting | `npm.cmd run lint` (`eslint .`) | **Passed** (0 errors, 0 warnings) |
| Type Checking | `npm.cmd run typecheck` (`svelte-check --tsconfig ./tsconfig.json`) | **Passed** (0 errors, 0 warnings) |
| Unit & Integration Tests | `npm.cmd test` (`vitest run`) | **Passed** — **12 test files, 59 tests** (+6 new tests from baseline 53) |
| Production Build | `npm.cmd run build` (`wxt build`) | **Passed** — `.output/chrome-mv3/` (`718.97 kB` total) |
| Release Packaging | `npm.cmd run build:zip` (`wxt zip`) | **Passed** — `.output/repatho-1.0.0-chrome.zip` (`534.02 kB`) |
| E2E Tests (Chromium) | `npm.cmd run test:e2e` (`playwright test`) | **Passed** — 1 full lifecycle test (`12.4s`, `13.1s` total) |
| MV3 Manifest & Site Asset Check | Inline Node validation matching `ci.yml` | **Passed** — valid MV3 manifest, zero broad upfront host permissions, zero broken local site refs |
| Prod Security Audit | `npm.cmd audit --omit=dev` | **Passed** — **0 vulnerabilities** |

### New Tests Added
- `tests/unit/AuditRegressions.test.ts`: backslash rejection in `matchPathPrefix` (`PATH_PREFIX_BACKSLASH`).
- `tests/unit/UrlValidator.test.ts`: backslash rejection, forbidden query key characters (`=`, `&`, `#`, `?`, space), and non-finite `sortOrder` (`NaN`) rejection.
- `tests/unit/UrlTransformer.test.ts`: malformed percent-encoding resilience, valueless mapped flag replacement, empty replacement value, UTF-8 preservation, and fragment preservation.
- `tests/unit/RuleCompiler.test.ts`: IPv6 loopback bracket escaping in `buildExactOriginRegexFilter` (`http://[::1]:8080`).
- `tests/unit/ConflictDetector.test.ts`: `SELF_REDIRECT` blocking with default port normalization, and `indexConflictsBySiteId` excluding primary kept `DUPLICATE_SOURCE` rule.
- `tests/integration/AuditRegressions.test.ts`: preserving accurate `existingManagedRules.length` when `MAX_NUMBER_OF_REGEX_RULES` is exceeded.

---

## Remaining Issues

1. **Upstream Dev-Only Advisory (`BH-15`)**: `domutils@3.2.2` inside `wxt -> linkedom -> htmlparser2` awaits an upstream upgrade to `htmlparser2 >=11` (no production exposure).
2. **Store Assets Bundled in Extension ZIP**: `public/google-store/*.png` (~450 kB) are copied into `.output/chrome-mv3/google-store/` and `.output/repatho-1.0.0-chrome.zip` by WXT. Moving them outside `public/` would significantly reduce the extension package size; left unchanged here to avoid breaking any external references without user confirmation.
3. **Optional Minor/Patch Dependency Bumps**: `svelte` (`5.61.1 -> 5.63.0`), `svelte-check` (`4.8.1 -> 4.8.2`), and `typescript-eslint` (`8.76.0 -> 8.77.0`) have no security advisories and can be bumped during routine maintenance.
4. **Chrome Web Store Dashboard Prerequisites (Non-code)**: As tracked in `docs/CHROME_WEB_STORE_RELEASE_CHECKLIST.md`, a monitored publisher support email address must be added to `PRIVACY.md`, `site/privacy.md`, `site/privacy.html`, and the Developer Dashboard prior to submission.
5. **Pre-existing Deferred Items**: As noted in `docs/audits/REMEDIATION_REPORT.md`, splitting `extension.e2e.spec.ts` into smaller specs and adding optional unsaved-changes prompts when switching sites remain optional future improvements.

---

## Final Assessment

**Production & Chrome Web Store Readiness: Ready (subject to standard publisher dashboard prerequisites).**

Repatho exhibits strong security hygiene, accurate Manifest V3 least-privilege permissions, reliable `declarativeNetRequest` compilation with loop/conflict protection, clean dark/light theme accessibility, and zero production vulnerabilities. Every safely fixable functional, concurrency, UI/UX, accessibility, CI, and documentation issue identified during this audit has been resolved and validated against unit, integration, build, static asset, manifest, and real Chromium E2E checks.
