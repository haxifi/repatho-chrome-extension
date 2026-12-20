# Multi-Pass Independent Code Review

## 1. Review Methodology

This audit evaluated the Repatho codebase across seven independent focused review passes covering architecture, runtime correctness, extension security, runtime resource efficiency, TypeScript/Svelte 5 code quality, automated test effectiveness, and UI/UX accessibility:

1. **Review 1 – Architecture & Design**: Module layering (`domain` -> `application` -> `infrastructure`), dependency direction, separation of responsibilities, duplication, and dead code.
2. **Review 2 – Functional Correctness & Bug Hunting**: URL matching, raw query transformation parity, conflict/cycle detection, schema migrations, concurrent configuration/rule mutations, and simulator-vs-DNR alignment.
3. **Review 3 – Security & Privacy**: Manifest V3 least privilege, optional host permissions, `runtime.onMessage` sender checks, import/file validation, Content Security Policy compliance, and storage disclosure accuracy.
4. **Review 4 – Performance & Resource Management**: Chrome API call batching, redundant rule synchronization, Svelte 5 signal overhead inside derived computations, and event/timer cleanup.
5. **Review 5 – TypeScript, Svelte & Code Quality**: Strict nullability, unsafe type assertions, error handling across extension listeners, and Svelte 5 runes lifecycle correctness.
6. **Review 6 – Testing Quality & Coverage**: Mock fidelity (`ChromeMocks.ts`), missing negative/edge regressions, and browser E2E test hygiene.
7. **Review 7 – UI/UX & Accessibility**: Dialog focus management, WCAG 2.1 AA color contrast across Dark and Light themes, keyboard navigation, live announcements, form validation UX, and popup responsiveness.

## 2. Severity Summary

| Severity | Total Findings | Confirmed Bugs | Fixed | Deferred / Accepted Debt |
|---|---:|---:|---:|---:|
| Critical | 3 | 3 | 3 | 0 |
| High | 10 | 10 | 10 | 0 |
| Medium | 15 | 6 | 15 | 0 |
| Low | 8 | 1 | 6 | 2 |
| **Total** | **36** | **20** | **34** | **2** |

## 3. Consolidated Findings

### Critical

- **`REV-CRIT-01`** *(Pass 5 / Pass 7 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/components/SiteEditor.svelte`](../../src/components/SiteEditor.svelte)
  - **Explanation**: Validation and conflict `{#each}` blocks keyed solely by `${issue.code}-${issue.message}` or `issue.code` threw Svelte 5 `each_key_duplicate` runtime errors when two empty query mappings (or duplicate removal validation errors / duplicate conflicts) existed simultaneously.
  - **Reproduction**: Click `+ Add Mapping` twice in a row with empty parameter keys, triggering duplicate `QUERY_KEY_REQUIRED` issues with identical code and message.
  - **Expected & Solution**: Key each validation/conflict list with unique index prefixes (`(${i}-${issue.code}-${issue.message})`, `(${idx}-${key})`, `(${idx}-${mapping.id})`). Covered by E2E click test in [`tests/e2e/extension.e2e.spec.ts`](../../tests/e2e/extension.e2e.spec.ts).

- **`REV-CRIT-02`** *(Pass 2 / Pass 5 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/domain/ConfigurationMigrator.ts`](../../src/domain/ConfigurationMigrator.ts), [`src/domain/interfaces/index.ts`](../../src/domain/interfaces/index.ts)
  - **Explanation**: `sanitizeImportedOrLegacyV0()` silently coerced malformed unversioned objects (e.g., missing `groups`, non-object `settings`, or non-array nested collections) into empty defaults instead of failing migration and preserving a recovery backup.
  - **Reproduction**: Pass `{ settings: { enabled: true }, corruptPayload: true }` or `{ groups: [{ name: 'G1', categories: 'invalid' }] }` to `migrateAndValidateConfiguration()`.
  - **Expected & Solution**: Return explicit migration failure / `validationIssues` alongside `recoveredFromError: true` and `rawBackup` so `ChromeStorageRepository` saves `urm_corrupted_backup`. Covered by unit and integration tests.

- **`REV-CRIT-03`** *(Pass 2 / Pass 5 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/infrastructure/chrome/DynamicRulesManager.ts`](../../src/infrastructure/chrome/DynamicRulesManager.ts)
  - **Explanation**: Detaching `const isRegexSupported = this.dnr.isRegexSupported` before calling `isRegexSupported(...)` inside `Promise.all` dropped receiver `this` binding, raising a `TypeError` when `this.dnr` relies on `this` (caught and turned into regex validation errors that dropped active rules).
  - **Expected & Solution**: Bind the method to `this.dnr` via `this.dnr.isRegexSupported?.bind(this.dnr)` before concurrent validation. Covered in [`tests/integration/DynamicRulesSync.test.ts`](../../tests/integration/DynamicRulesSync.test.ts) and [`tests/integration/AuditRegressions.test.ts`](../../tests/integration/AuditRegressions.test.ts).

### High

- **`REV-HIGH-01`** *(Pass 2 / Pass 5 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/components/SiteEditor.svelte`](../../src/components/SiteEditor.svelte)
  - **Explanation**: An unconstrained `$effect(() => syncFormFromSite(site))` re-ran whenever `configuration` reloaded or another toolbar/sidebar control updated parent state, discarding unsaved edits in the open form.
  - **Solution**: Track `${site.id}:${isNew}` identity and external `site.enabled` updates explicitly using `untrack(() => syncFormFromSite(site))`.

- **`REV-HIGH-02`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`entrypoints/options/App.svelte`](../../entrypoints/options/App.svelte)
  - **Explanation**: `handleSaveSite()` unconditionally cleared `draftNewSite` after `saveSiteWithPermission()`, destroying the user's unsaved new site view even when `result.saved` was `false`.
  - **Solution**: Drop `draftNewSite` only when `result.saved` is `true`; retain draft state otherwise.

- **`REV-HIGH-03`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/infrastructure/storage/ChromeStorageRepository.ts`](../../src/infrastructure/storage/ChromeStorageRepository.ts)
  - **Explanation**: `load()` cached `lastSerializedConfig` before returning a migrated v0 -> v1 configuration, preventing immediate persistence of the migrated schema v1 structure on save.
  - **Solution**: Remove premature write-cache seeding in `load()` and compare via key-order-independent `canonicalJsonStringify()`.

- **`REV-HIGH-04`** *(Pass 2 / Pass 4 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/application/ConfigurationService.ts`](../../src/application/ConfigurationService.ts)
  - **Explanation**: Overlapping storage read-modify-write mutations (`createGroup`, `updateGroup`, `deleteGroup`, categories, sites, `updateSettings`, `save`) could interleave and lose updates.
  - **Solution**: Serialize all write operations through `enqueueMutation()`. Verified by concurrent `Promise.all` group creation test.

- **`REV-HIGH-05`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/domain/UrlTransformer.ts`](../../src/domain/UrlTransformer.ts)
  - **Explanation**: Rebuilding query strings solely via `URLSearchParams.toString()` re-encoded untouched `%20` values as `+` and appended `=` to valueless flag parameters (`?flag` -> `?flag=`), diverging from Chrome `declarativeNetRequest` `queryTransform`.
  - **Solution**: Added `transformRawSearch()` to perform raw segment-level key replacement (`replaceOnly`) and removal while keeping untouched parameters verbatim.

- **`REV-HIGH-06`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/application/RedirectService.ts`](../../src/application/RedirectService.ts)
  - **Explanation**: `simulateUrl()` evaluated sites in hierarchy iteration order rather than Chrome DNR priority order, allowing disabled or blocked lower-priority sites to shadow higher-priority active rules or misreport matches.
  - **Solution**: Evaluate active non-blocked rules sorted by `computeRulePriority()` and prefix length before falling back to disabled/blocked candidates.

- **`REV-HIGH-07`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/domain/ConflictDetector.ts`](../../src/domain/ConflictDetector.ts)
  - **Explanation**: `ConflictDetector` relied on non-null assertions (`!`) in Tarjan SCC state, treated `'/'` prefixes differently from `undefined`, and flagged chains/loops across prefixes even when a higher-priority rule on the target host shadowed the returning prefix.
  - **Solution**: Eliminated non-null assertions, normalized `'/'` root prefixes, deduplicated keys per `site.id`, and incorporated `prefixCovers` + `other.priority > nodeB.priority` shadowing checks.

- **`REV-HIGH-08`** *(Pass 2 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/stores/extensionState.svelte.ts`](../../src/stores/extensionState.svelte.ts), [`src/domain/ConflictDetector.ts`](../../src/domain/ConflictDetector.ts)
  - **Explanation**: `conflictsBySiteId` indexed all `siteIds` for `DUPLICATE_SOURCE`, marking the retained primary active site (`siteIds[0]`) with a `"Blocked"` badge in the sidebar.
  - **Solution**: Index only `conflict.siteIds.slice(1)` for `DUPLICATE_SOURCE` via `indexConflictsBySiteId()`.

- **`REV-HIGH-09`** *(Pass 2 / Pass 3 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/domain/UrlValidator.ts`](../../src/domain/UrlValidator.ts)
  - **Explanation**: `validateAndNormalizePathPrefix()` permitted non-ASCII characters in `matchPathPrefix`, risking RE2/UTF-8 encoding mismatches against Chrome's canonical percent-encoded URL matching.
  - **Solution**: Reject non-ASCII characters with explicit `PATH_PREFIX_NON_ASCII` validation issue and restrict valid query keys cleanly via type guard `isValidQueryKey`.

- **`REV-HIGH-10`** *(Pass 2 / Pass 3 — Confirmed Bug, Fixed)*
  - **Affected**: [`src/infrastructure/chrome/DynamicRulesManager.ts`](../../src/infrastructure/chrome/DynamicRulesManager.ts), [`src/application/PermissionService.ts`](../../src/application/PermissionService.ts), [`src/domain/utils.ts`](../../src/domain/utils.ts)
  - **Explanation**: Origin checks did not account for wildcard patterns (`http://*/*`, `<all_urls>`); DNR rule diffing compared non-canonical object key orders; and `updateDynamicRules()` failures could leave rule tracking inconsistent.
  - **Solution**: Added `hasMatchingGrantedOrigin()`, canonicalized DNR rule equality with `canonicalJsonStringify()`, pre-recorded union of existing/desired tracked IDs before `updateDynamicRules()`, and isolated DNR update vs ID persistence `try/catch` blocks.

### Medium

- **`REV-MED-01`** *(Pass 1)*: Eliminated inverse dependency `domain/RuleCompiler.ts` -> `application/HierarchyService.ts` by moving pure hierarchy functions into [`src/domain/Hierarchy.ts`](../../src/domain/Hierarchy.ts) *(Fixed)*.
- **`REV-MED-02`** *(Pass 1 / Pass 5)*: Consolidated duplicated `isPlainObject()` into [`src/domain/utils.ts`](../../src/domain/utils.ts) with strict prototype verification (`Object.prototype` or `null`) to reject `Date`/class instances *(Fixed)*.
- **`REV-MED-03`** *(Pass 1 / Pass 4)*: Stopped [`RedirectService.getDiagnostics()`](../../src/application/RedirectService.ts) from calling `rulesManager.sync()` on read queries; inspects `getActiveManagedRules()` and returns `diagnostics` alongside `SYNC_RULES` in [`src/shared/messages.ts`](../../src/shared/messages.ts) *(Fixed)*.
- **`REV-MED-04`** *(Pass 4)*: Replaced N sequential permission `contains()` queries and sequential `isRegexSupported()` awaits inside `DynamicRulesManager` with single `getGrantedOrigins()` lookup and `Promise.all` regex validation *(Fixed)*.
- **`REV-MED-05`** *(Pass 4 / Pass 5)*: Replaced `SvelteMap`/`SvelteSet` allocations inside derived signals with pure helper calls (`indexConflictsBySiteId`, `buildOriginPermissionEntries`, `toReadonlySet`) and added `pendingLocalWriteCount` suppression for self-triggered storage reloads in [`src/stores/extensionState.svelte.ts`](../../src/stores/extensionState.svelte.ts) *(Fixed)*.
- **`REV-MED-06`** *(Pass 3 / Pass 5)*: Hardened [`entrypoints/background.ts`](../../entrypoints/background.ts) with `.catch()` error handling across lifecycle listeners (`onInstalled`, `onStartup`, `storage.onChanged`, `permissions.*`) and explicit `sender.tab !== undefined` rejection for untrusted content-script contexts *(Fixed)*.
- **`REV-MED-07`** *(Pass 3)*: Updated [`PRIVACY.md`](../../PRIVACY.md) to explicitly document the extension-origin `window.localStorage` (`repatho-theme`) zero-flash theme mirror alongside `chrome.storage.local` *(Fixed)*.
- **`REV-MED-08`** *(Pass 7)*: Created [`src/utils/dialogA11y.ts`](../../src/utils/dialogA11y.ts) (`modalDialog` action) providing `Tab`/`Shift+Tab` focus trap, initial focus placement, topmost-dialog `Escape` handling, focus restoration, and `aria-describedby` across [`ConfirmDialog.svelte`](../../src/components/ConfirmDialog.svelte), [`GroupCategoryModal.svelte`](../../src/components/GroupCategoryModal.svelte), [`ImportExportModal.svelte`](../../src/components/ImportExportModal.svelte), and [`PermissionsModal.svelte`](../../src/components/PermissionsModal.svelte) *(Fixed)*.
- **`REV-MED-09`** *(Pass 3 / Pass 7 — Bug + UX, Fixed)*: Added 2 MB file size limit, `FileReader.onerror` handling, 25-issue DOM cap, `copiedExportTimer` cleanup, `<label for="import-json-textarea" class="sr-only">`, `aria-invalid`/`aria-describedby`, and `:focus-within` ring on file input button in [`src/components/ImportExportModal.svelte`](../../src/components/ImportExportModal.svelte).
- **`REV-MED-10`** *(Pass 7)*: Added `novalidate`, `aria-invalid`, `aria-describedby`, `overflow-x-auto` table wrapper, `<caption>`, `scope="col"`, row-specific `Remove` labels, and `removal-key-input` label in [`src/components/SiteEditor.svelte`](../../src/components/SiteEditor.svelte) *(Fixed)*.
- **`REV-MED-11`** *(Pass 5 / Pass 7 — Bug + A11y, Fixed)*: Deferred closing `GroupCategoryModal` until `ext.*` saves complete and kept a persistent `aria-live="polite"` notices container + screen-reader theme change announcement in [`entrypoints/options/App.svelte`](../../entrypoints/options/App.svelte).
- **`REV-MED-12`** *(Pass 7 — Bug + UI, Fixed)*: Fixed [`entrypoints/popup/App.svelte`](../../entrypoints/popup/App.svelte) to iterate all `ext.diagnostics.errors` (instead of `[0]` only), added `role="alert"`, `aria-live="polite"`, `break-words`, `max-w-full`, and flex `min-w-0` guards.
- **`REV-MED-13`** *(Pass 7)*: Corrected WCAG 2.1 AA contrast ratios in [`src/assets/tailwind.css`](../../src/assets/tailwind.css) (`--text-subtle`, `--text-muted` light, `--brand-primary-hover` light, `--status-success-solid`, `--status-warning-solid`, switch off/muted fills), added `.repatho-btn-primary:focus-visible`, `SidebarTree` `focus-visible` & touch targets, `prefers-reduced-motion`, `forced-colors: active`, and WCAG 2.5.3 Label-in-Name alignment (`Donate — Support Repatho`) *(Fixed)*.
- **`REV-MED-14`** *(Pass 6)*: Strengthened [`tests/integration/ChromeMocks.ts`](../../tests/integration/ChromeMocks.ts) (`structuredClone` on full `get()`, wildcard origin matching in `MockPermissionsApi`, RE2-like + injectable `isRegexSupported` and quota enforcement in `MockDeclarativeNetRequestApi`) and guarded E2E screenshot writes behind `UPDATE_SCREENSHOTS=1` in [`tests/e2e/extension.e2e.spec.ts`](../../tests/e2e/extension.e2e.spec.ts) *(Fixed)*.
- **`REV-MED-15`** *(Pass 4 / Pass 7 — Bug + A11y, Fixed)*: Added `aria-live="polite"` output/copy announcements and timer cleanup on [`src/components/TestUrlPanel.svelte`](../../src/components/TestUrlPanel.svelte), and skipped `originEntries` derivation when [`PermissionsModal.svelte`](../../src/components/PermissionsModal.svelte) is closed.

### Low

- **`REV-LOW-01`** *(Pass 2 — Bug, Fixed)*: Replaced locale-dependent `localeCompare` tie-breaker in [`src/domain/RuleCompiler.ts`](../../src/domain/RuleCompiler.ts) with deterministic code-unit ordering.
- **`REV-LOW-02`** *(Pass 1 / Pass 5)*: Removed dead code/exports (`STORAGE_KEYS.LAST_SYNC_STATUS`, `StorageRepository.saveBackup`, `PermissionChecker.removeOriginPermission`, `RedirectService.previewCompiledRules`, redundant theme store re-exports, and duplicate `bootstrapInitialTheme()` invocation) *(Fixed)*.
- **`REV-LOW-03`** *(Pass 5)*: Replaced non-null assertion `document.getElementById('app')!` with explicit null guards in [`entrypoints/options/main.ts`](../../entrypoints/options/main.ts) and [`entrypoints/popup/main.ts`](../../entrypoints/popup/main.ts) *(Fixed)*.
- **`REV-LOW-04`** *(Pass 4)*: Cleared pending `statusTimer` inside `clearNotice()` and timeout completion in [`src/stores/extensionState.svelte.ts`](../../src/stores/extensionState.svelte.ts) *(Fixed)*.
- **`REV-LOW-05`** *(Pass 7)*: Set stable `aria-label="Global redirection"` on the Options global switch, `min-w-0` on flex children, and wrapped tooltip text cleanly in CSS *(Fixed)*.
- **`REV-LOW-06`** *(Dependency Audit)*: Updated `@types/node` from `^24.0.0` to `^26.6.12` to align with Node.js `26.15.1` *(Fixed — see [Dependency Freshness Audit](DEPENDENCY_FRESHNESS_AUDIT.md))*.
- **`REV-LOW-07`** *(Pass 1 / Pass 6 — Deferred)*: `src/stores/extensionState.svelte.ts` instantiates default infrastructure/services at module scope rather than via dependency injection helper; `tests/e2e/extension.e2e.spec.ts` remains a single cohesive Chromium lifecycle suite (`10.8s` runtime) rather than split multi-spec browser launches.
- **`REV-LOW-08`** *(Pass 2 / Pass 7 — Deferred / Platform Limitation)*: Unsaved-edit prompt when switching sites in `SiteEditor` is intentionally omitted to keep rule browsing lightweight; Vitest unit/integration `isRegexSupported` checks validate JavaScript `RegExp` rather than Chrome's native RE2 engine (which is still exercised directly against Chrome in E2E).
