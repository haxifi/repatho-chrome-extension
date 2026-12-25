# Development Guide

## 1. Runtime & Environment Setup

Repatho targets **Node.js `26.15.1`**, as declared in [`.nvmrc`](../.nvmrc) and [`package.json`](../package.json) (`engines.node`).

```bash
node --version   # Expect v26.15.1
npm --version
npm ci
```

Any Node.js version manager or standard local installation providing Node.js `26.15.1` works across Windows, macOS, and Linux. On Windows systems where PowerShell execution policy restricts `npm.ps1`, use `npm.cmd` instead of `npm`.

Before running Playwright E2E tests for the first time, install Chromium and build the extension:

```bash
npx playwright install chromium
npm run build
npm run test:e2e
```

---

## 2. How to Modify the Codebase (Concrete Extension Recipes)

### A. Add Domain Entities or Fields

1. Define/update interfaces in [`src/domain/models/types.ts`](../src/domain/models/types.ts) (never import Chrome or Svelte here).
2. Update factory helpers (`createEmptyGroup`, `createEmptyCategory`, `createEmptySite`, etc.) in [`src/domain/models/defaults.ts`](../src/domain/models/defaults.ts) using `generateId()` for any new entity ID.
3. Add pure validation rules in [`src/domain/UrlValidator.ts`](../src/domain/UrlValidator.ts) (`validateSite`, `validateConfiguration`, duplicate ID tracking).
4. Add unit tests in [`tests/unit/UrlValidator.test.ts`](../tests/unit/UrlValidator.test.ts).

### B. Modify URL Transformation Behavior

1. Origin/prefix matching rules live in [`src/domain/UrlMatcher.ts`](../src/domain/UrlMatcher.ts) (`matchesPathPrefix`, `matchesSiteUrl`).
2. Simulation transformation logic lives in [`src/domain/UrlTransformer.ts`](../src/domain/UrlTransformer.ts) (`transformRawSearch`, `transformSearchParams`, `transformUrl`).
3. Live browser redirect rule generation lives in [`src/domain/RuleCompiler.ts`](../src/domain/RuleCompiler.ts) (`buildExactOriginRegexFilter`, `RuleCompiler.compileSites`).
4. **Important**: Any transformation change must be aligned between `UrlTransformer.ts` and `RuleCompiler.ts` and verified against real Chromium in [`tests/e2e/extension.e2e.spec.ts`](../tests/e2e/extension.e2e.spec.ts) plus unit tests in [`tests/unit/UrlTransformer.test.ts`](../tests/unit/UrlTransformer.test.ts) and [`tests/unit/RuleCompiler.test.ts`](../tests/unit/RuleCompiler.test.ts).

### C. Add Application Services

1. Create a pure TypeScript service in `src/application/` accepting repository/checker interfaces from [`src/domain/interfaces/index.ts`](../src/domain/interfaces/index.ts).
2. Wire it in [`entrypoints/background.ts`](../entrypoints/background.ts) and/or [`src/stores/extensionState.svelte.ts`](../src/stores/extensionState.svelte.ts).
3. Add integration tests with mock adapters from [`tests/integration/ChromeMocks.ts`](../tests/integration/ChromeMocks.ts).

### D. Integrate New Chrome APIs

1. Define an interface wrapper (e.g., `DeclarativeNetRequestApiLike` in [`src/infrastructure/chrome/DynamicRulesManager.ts`](../src/infrastructure/chrome/DynamicRulesManager.ts) or `ChromePermissionsApiLike` in [`src/application/PermissionService.ts`](../src/application/PermissionService.ts)) so the adapter remains testable in Vitest.
2. Put concrete Chrome API calls inside `src/infrastructure/` or `entrypoints/background.ts`.
3. If introducing new background message types, add the union variant in [`src/shared/messages.ts`](../src/shared/messages.ts) and update `isValidBackgroundMessage()` alongside `isAuthorizedExtensionSender()` in [`entrypoints/background.ts`](../entrypoints/background.ts).

### E. Add or Modify Permissions

1. Declare minimal required permissions in [`wxt.config.ts`](../wxt.config.ts) (`manifest.permissions` / `manifest.optional_host_permissions`).
2. Update [`src/application/PermissionService.ts`](../src/application/PermissionService.ts) to request optional permissions strictly during explicit user actions.
3. Update [`PRIVACY.md`](../PRIVACY.md), [`docs/SECURITY_AND_PERMISSIONS.md`](SECURITY_AND_PERMISSIONS.md), and [`docs/GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`](GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md).

### F. Modify Configuration Schema (`schemaVersion`)

1. Increment `CURRENT_SCHEMA_VERSION` in [`src/domain/models/types.ts`](../src/domain/models/types.ts).
2. Register a deterministic migration step `MIGRATIONS[previousVersion]` in [`src/domain/ConfigurationMigrator.ts`](../src/domain/ConfigurationMigrator.ts).
3. Update `prepareConfigurationForExport()` in `ConfigurationMigrator.ts` and `validateConfiguration()` in [`src/domain/UrlValidator.ts`](../src/domain/UrlValidator.ts).
4. Add migration tests in [`tests/unit/ConfigurationMigrator.test.ts`](../tests/unit/ConfigurationMigrator.test.ts) and persistence tests in [`tests/integration/ConfigurationPersistence.test.ts`](../tests/integration/ConfigurationPersistence.test.ts).

### G. Implement New Options UI Features (Svelte 5)

1. Expose reactive state (`$state`, `$derived`) and actions from [`src/stores/extensionState.svelte.ts`](../src/stores/extensionState.svelte.ts) or [`src/stores/theme.svelte.ts`](../src/stores/theme.svelte.ts).
2. Build modular Svelte 5 components under `src/components/` using `$props()`, `$state()`, `$derived()`, `SvelteSet`/`SvelteMap`, centralized design tokens from [`src/assets/tailwind.css`](../src/assets/tailwind.css), and accessible ARIA attributes.
3. Compose the component inside [`entrypoints/options/App.svelte`](../entrypoints/options/App.svelte) and document styling/interaction patterns in [`docs/UI_UX_GUIDELINES.md`](UI_UX_GUIDELINES.md).

### H. Extend the Popup

1. Keep [`entrypoints/popup/App.svelte`](../entrypoints/popup/App.svelte) lightweight (status, diagnostics, quick toggles, Options navigation — do not duplicate the full editor).
2. Consume [`src/stores/extensionState.svelte.ts`](../src/stores/extensionState.svelte.ts) and [`src/stores/theme.svelte.ts`](../src/stores/theme.svelte.ts), then verify via `svelte-check` and Playwright E2E.

### I. Add Tests

- **Unit**: `tests/unit/*.test.ts` (run with `npm run test:unit`)
- **Integration**: `tests/integration/*.test.ts` (run with `npm run test:integration`)
- **E2E**: [`tests/e2e/extension.e2e.spec.ts`](../tests/e2e/extension.e2e.spec.ts) (rebuild with `npm run build`, then run `npm run test:e2e`)

### J. Update Documentation

Whenever behavior, permissions, schema, or UI workflows change, update the corresponding files in `docs/` (`REQUIREMENTS_TRACEABILITY.md`, `GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`, `ARCHITECTURE.md`, etc.) before merging.
