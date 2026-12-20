# Audit Remediation Report

This report summarizes all code, architecture, security, performance, accessibility, test, dependency, and documentation remediations applied following the [Multi-Pass Code Review](MULTI_PASS_CODE_REVIEW.md) and [Dependency Freshness Audit](DEPENDENCY_FRESHNESS_AUDIT.md).

## 1. Summary of Changes by Area

### Architecture & Code Quality
- **Pure Domain Layer Restoration (`REV-MED-01`)**: Extracted effective activation computations from `src/application/HierarchyService.ts` into [`src/domain/Hierarchy.ts`](../../src/domain/Hierarchy.ts) so [`src/domain/RuleCompiler.ts`](../../src/domain/RuleCompiler.ts) has zero `application/` imports. `HierarchyService` remains a thin backward-compatible facade.
- **Shared Domain Utilities (`REV-MED-02`, `REV-HIGH-10`)**: Created [`src/domain/utils.ts`](../../src/domain/utils.ts) with prototype-checked `isPlainObject()`, `toReadonlySet()`, and key-order-independent `canonicalJsonStringify()`.
- **Conflict Indexing Extraction (`REV-HIGH-08`, `REV-MED-05`)**: Moved per-site conflict indexing into [`indexConflictsBySiteId()`](../../src/domain/ConflictDetector.ts) and origin permission entry indexing into [`buildOriginPermissionEntries()`](../../src/application/PermissionService.ts), keeping Svelte stores free of redundant signal map proxies.
- **Dead Code Removal & Null Safety (`REV-LOW-02`, `REV-LOW-03`)**: Removed unused `STORAGE_KEYS.LAST_SYNC_STATUS`, unused interface methods (`StorageRepository.saveBackup`, `PermissionChecker.removeOriginPermission`), `RedirectService.previewCompiledRules`, redundant theme re-exports + duplicate `bootstrapInitialTheme()` call in [`src/stores/theme.svelte.ts`](../../src/stores/theme.svelte.ts), and unchecked `!` mount assertions in `entrypoints/*/main.ts`.

### Functional & Chrome DNR Reliability
- **Svelte Runtime & Draft Preservation (`REV-CRIT-01`, `REV-HIGH-01`, `REV-HIGH-02`, `REV-MED-11`)**: Fixed duplicate `{#each}` keys crashing `SiteEditor`, stopped background reloads from wiping unsaved form drafts via identity tracking + `untrack()`, preserved new drafts when `saveSiteWithPermission()` fails, and closed `GroupCategoryModal` only after persistence completes.
- **Schema Migration & Backup Protection (`REV-CRIT-02`, `REV-HIGH-03`)**: Tightened `sanitizeImportedOrLegacyV0()` so corrupted legacy payloads fail validation and preserve `urm_corrupted_backup`, and removed premature write-cache assignment in `ChromeStorageRepository.load()` so v0 -> v1 upgrades persist immediately.
- **Concurrency & Synchronization (`REV-CRIT-03`, `REV-HIGH-04`, `REV-HIGH-10`, `REV-MED-03`, `REV-MED-04`, `REV-MED-06`)**:
  - Serialized all `ConfigurationService` write paths via `enqueueMutation()`.
  - Fixed `this` binding for `this.dnr.isRegexSupported.bind(this.dnr)`, batched permission checks via single `getGrantedOrigins()` lookup (`hasMatchingGrantedOrigin()`), parallelized regex checks via `Promise.all`, pre-recorded tracked rule IDs before `updateDynamicRules()`, and separated error handling for DNR writes vs ID persistence.
  - Made `RedirectService.getDiagnostics()` read-only (`getActiveManagedRules()`) and attached `.catch()` error handling + `sender.tab !== undefined` checks in [`entrypoints/background.ts`](../../entrypoints/background.ts).
- **URL Matching, Simulation & Conflicts (`REV-HIGH-05`, `REV-HIGH-06`, `REV-HIGH-07`, `REV-HIGH-09`, `REV-LOW-01`)**: Preserved raw query percent-encoding (`%20`) and valueless flags in [`UrlTransformer.ts`](../../src/domain/UrlTransformer.ts), rejected non-ASCII prefixes in [`UrlValidator.ts`](../../src/domain/UrlValidator.ts), aligned `RedirectService.simulateUrl()` evaluation order with Chrome DNR priority, eliminated Tarjan non-null assertions and priority-shadowed false loop reports in [`ConflictDetector.ts`](../../src/domain/ConflictDetector.ts), and replaced `localeCompare` tie-breakers in [`RuleCompiler.ts`](../../src/domain/RuleCompiler.ts).

### Security, Privacy, UI/UX & Accessibility
- **Privacy Disclosure & Listener Guards (`REV-MED-06`, `REV-MED-07`)**: Updated [`PRIVACY.md`](../../PRIVACY.md) to document the local `repatho-theme` mirror in `window.localStorage` alongside `chrome.storage.local` and tightened sender origin/tab guards in `background.ts`.
- **Accessible Modal Architecture (`REV-MED-08`, `REV-MED-09`)**: Added [`src/utils/dialogA11y.ts`](../../src/utils/dialogA11y.ts) (`modalDialog` action) with focus trapping, initial focus placement, topmost-dialog `Escape` closing, focus restoration, and `aria-describedby` across all four dialogs; hardened `ImportExportModal` with a 2 MB file guard, `FileReader.onerror` handling, 25-issue DOM cap, timer cleanup, accessible textarea label, and `:focus-within` ring.
- **Forms, Notices, Contrast & Popup Layout (`REV-MED-10`, `REV-MED-12`, `REV-MED-13`, `REV-MED-15`, `REV-LOW-05`)**:
  - Updated [`src/assets/tailwind.css`](../../src/assets/tailwind.css) tokens for WCAG AA text/button/switch contrast in both Dark and Light themes, added `.repatho-btn-primary:focus-visible`, `@media (prefers-reduced-motion: reduce)`, `@media (forced-colors: active)`, and multi-line tooltip wrapping.
  - Updated `SiteEditor.svelte`, `SidebarTree.svelte`, `TestUrlPanel.svelte`, `options/App.svelte`, and `popup/App.svelte` with `novalidate`, `aria-invalid`/`aria-describedby`, persistent `aria-live="polite"` regions, WCAG 2.5.3 Label-in-Name PayPal label (`Donate — Support Repatho`), complete `diagnostics.errors` iteration, and full keyboard focus visibility.

## 2. Dependencies Updated

- Updated `@types/node` in [`package.json`](../../package.json) and [`package-lock.json`](../../package-lock.json) from `^24.0.0` (`24.19.5`) to `^26.6.12` (`26.6.12`), matching the project's documented Node.js `26.15.1` runtime (`0` vulnerabilities reported by `npm audit --omit=dev`).
- Intentionally retained `typescript@~5.9.3` (`5.9.3`) because `typescript-eslint@8.76.0` requires `typescript >=4.8.4 <6.1.0`.

## 3. Regression Tests & Test Harness Enhancements

- Strengthened [`tests/integration/ChromeMocks.ts`](../../tests/integration/ChromeMocks.ts) with deep-cloned `get()` snapshots, Chrome wildcard origin pattern matching in `MockPermissionsApi`, JS `RegExp` + fault-injectable `isRegexSupported`, and `MAX_NUMBER_OF_DYNAMIC_RULES` / `MAX_NUMBER_OF_REGEX_RULES` enforcement.
- Added unit tests in [`tests/unit/UrlTransformer.test.ts`](../../tests/unit/UrlTransformer.test.ts) (raw `%20` and valueless flag preservation) and [`tests/unit/AuditRegressions.test.ts`](../../tests/unit/AuditRegressions.test.ts) (non-ASCII `matchPathPrefix` rejection, malformed unversioned payload rejection, priority-shadowed non-loop conflict detection, canonical JSON key invariance, and prototype-safe `isPlainObject`).
- Added integration tests in [`tests/integration/AuditRegressions.test.ts`](../../tests/integration/AuditRegressions.test.ts) covering v0 -> v1 migration write-back, corrupted legacy backup recovery, concurrent `ConfigurationService` mutations, wildcard `http://*/*` permission batching, `isRegexSupported` rejection, shuffled-key DNR idempotency, failure recovery without orphan rule IDs, read-only `getDiagnostics()`, and priority-ordered `simulateUrl()`.
- Updated [`tests/e2e/extension.e2e.spec.ts`](../../tests/e2e/extension.e2e.spec.ts) to test rapid double empty `+ Add Mapping` clicks (guarding `each_key_duplicate`), modal `Escape` dismissal, and `PermissionsModal` live origin revocation (`Revoke`), while gating screenshot writes behind `UPDATE_SCREENSHOTS=1`.

## 4. Final Validation Status

| Check | Scope / Result |
|---|---|
| `npm ci` | Clean install from synchronized `package-lock.json` (`0` vulnerabilities) |
| `npm run lint` | `eslint .` passed (`0` errors, `0` warnings) |
| `npm run typecheck` | `svelte-check --tsconfig ./tsconfig.json` passed (`0` errors, `0` warnings) |
| `npm test` | Vitest passed: `12` files, `51` tests (`9` unit files / `40` tests + `3` integration files / `11` tests) |
| `npm run build` | `wxt build` produced `.output/chrome-mv3/` (`~260.4 kB` total, valid MV3 manifest & all icon sizes) |
| `npm run test:e2e` | Playwright passed in real Chromium (`1` comprehensive end-to-end lifecycle test) |
| `npm run build:zip` | `wxt zip` generated `.output/repatho-1.0.0-chrome.zip` (`~80.4 kB`) |
| `npm audit --omit=dev` | `0` vulnerabilities across `21` production dependencies |

## 5. Remaining Technical Debt

- **Deferred (`REV-LOW-07`)**: Extract an explicit dependency injection factory for `extensionState.svelte.ts` if multi-instance UI tests expand; optionally split `extension.e2e.spec.ts` into smaller specs as E2E coverage grows.
- **Deferred (`REV-LOW-08`)**: Add an optional unsaved-changes confirmation when switching sites inside `SiteEditor` if user workflow complexity increases; keep live Chromium E2E checks as the authoritative validator for Chrome RE2 regex compatibility.
