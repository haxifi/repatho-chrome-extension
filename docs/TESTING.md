# Testing Strategy & Verification

## 1. Automated Test Layers

| Layer | Runner | Scope | Files |
|---|---|---|---|
| Unit | Vitest (`npm run test:unit`) | Origin validation, malformed schema rejection, non-ASCII & backslash prefixes, forbidden/control query key characters, non-finite `sortOrder`, URL matching, raw query & encoding parity, malformed percent-encoding resilience, query replacements/removals/duplicates, loop, `SELF_REDIRECT`, duplicate-index & priority-shadowing conflict detection, hierarchy activation, schema migrations, deterministic rule IDs, IPv6 regex escaping, theme persistence | [`tests/unit/`](../tests/unit/) (9 files, 45 tests) |
| Integration | Vitest (`npm run test:integration`) | Storage persistence, canonical write deduplication, v0 -> v1 migration persistence, corrupted backup recovery, serialized CRUD mutations, wildcard permission gating & revocation, idempotent DNR sync, `isRegexSupported` checks, pre-tracked partial failure recovery, accurate managed rule counts on limit overflow, read-only diagnostics, priority-ordered simulation, message sender authorization | [`tests/integration/`](../tests/integration/) (3 files, 14 tests) |
| Browser E2E | Playwright (`npm run test:e2e`) | Real Chromium + built `.output/chrome-mv3` extension + live local HTTP servers: Svelte 5 Options & Popup UI, Dark Mode default & Light/Dark persistence across restarts, brand colors, sidebar width, toolbar order, GitHub repository link & keyboard focus order, PayPal button, permission denial, real DNR main-frame redirects, path/query/ticket/removal/hash/duplicate behavior, Category/Group/Global toggles, redirect loop prevention, Test URL simulator, Permissions modal (`Escape` + `Revoke`), Export/Import round-trip | [`tests/e2e/extension.e2e.spec.ts`](../tests/e2e/extension.e2e.spec.ts) |

## 2. E2E Host Permission Harness Note

Chrome's `chrome.permissions.request()` confirmation bubble renders outside the DOM. In [`tests/e2e/extension.e2e.spec.ts`](../tests/e2e/extension.e2e.spec.ts):

- **Permission denial** is tested end-to-end by verifying that denied requests prevent site activation, leave `0` active rules, and do not redirect HTTP navigations.
- **Granted host access** for real `declarativeNetRequest` redirects is granted via `chrome.developerPrivate.addHostPermission` on `chrome://extensions/?id=<extensionId>` specifically for `http://localhost/*` and `http://127.0.0.1/*` within an isolated temporary profile directory.
- **Screenshot capture**: Docs screenshots under `docs/images/` are updated during E2E runs only when `UPDATE_SCREENSHOTS=1` is set so routine test runs do not dirty tracked binary PNG files.

## 3. Verification Gate

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run build:zip
```
