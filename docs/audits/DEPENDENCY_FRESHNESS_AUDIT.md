# Dependency Freshness Audit

## 1. Environment & Registry Verification

All dependency versions, dist-tags, peer constraints, engine ranges, and security advisories were verified directly against the workspace lockfile and live npm registry on **2026-12-18**:

- **Node.js**: `v26.15.1` (`engines.node: "26.15.1"` in [`package.json`](../../package.json), `.nvmrc`)
- **npm**: `11.21.3`
- **Production Advisory Scan (`npm audit --omit=dev --json`)**: `0` vulnerabilities across `21` production dependencies (`303` dev, `47` optional, `21` peer, `323` dependency nodes)
- **Full Advisory Scan (`npm audit --json`)**: `0` vulnerabilities across all `323` dependency nodes
- **Lockfile Deprecation Scan (`package-lock.json`)**: `0` deprecated packages across `324` package entries

## 2. Package Inventory & Upgrade Classification

| Package | Role | Spec (`package.json`) | Baseline / Installed | Latest Stable (`npm view`) | Classification | Action & Rationale |
|---|---|---|---:|---:|---|---|
| `svelte` | Runtime UI compiler | `^5.61.1` | `5.61.1` | `5.61.1` | Current | At latest stable; full Svelte 5 runes support |
| `wxt` | MV3 extension bundler | `^0.21.5` | `0.21.5` | `0.21.5` | Current | At latest stable; requires `vite ^6.3.4 \|\| ^7 \|\| ^8.0.0-0`, `typescript >=5.4` |
| `vite` *(via WXT)* | Build bundler | transitive | `8.4.4` | `8.4.4` | Current | At latest stable; `engines.node: ^20.19.0 \|\| >=22.12.0` |
| `@wxt-dev/module-svelte` | WXT Svelte integration | `^2.0.5` | `2.0.5` | `2.0.5` | Current | At latest stable; peer `wxt >=0.18.6`, `svelte >=5` |
| `tailwindcss` | Utility CSS v4 | `^4.3.5` | `4.3.5` | `4.3.5` | Current | At latest stable |
| `@tailwindcss/vite` | Tailwind Vite v4 plugin | `^4.3.5` | `4.3.5` | `4.3.5` | Current | At latest stable |
| `svelte-check` | Svelte & TS diagnostics | `^4.8.1` | `4.8.1` | `4.8.1` | Current | At latest stable; peer `svelte ^4 \|\| ^5`, `typescript ^5 \|\| ^6 \|\| ^7.1` |
| `@types/chrome` | Chrome MV3 typings | `^0.3.10` | `0.3.10` | `0.3.10` | Current | At latest stable; includes Chrome 102+ DNR & optional permissions types |
| `@types/node` | Node.js type definitions | `^24.0.0` -> `^26.6.12` | `24.19.5` -> `26.6.12` | `26.6.12` | **Category B** | **Updated** (`^24.0.0` -> `^26.6.12`) to match Node.js `26.15.1` APIs (`ts5.9` tag = `26.6.12`) |
| `typescript` | TypeScript compiler | `~5.9.3` | `5.9.3` | `7.1.2` (`6.0.3` in 6.x) | **Category C** | **Held at `~5.9.3`** due to `typescript-eslint` peer bounds (`<6.1.0`) and TS 6/7 breaking changes |
| `eslint` | Linter core | `^10.17.0` | `10.17.0` | `10.17.0` | Current | At latest stable |
| `@eslint/js` | ESLint recommended rules | `^10.0.1` | `10.0.1` | `10.0.1` | Current | At latest stable |
| `eslint-plugin-svelte` | Svelte lint rules | `^3.24.1` | `3.24.1` | `3.24.1` | Current | At latest stable; peer `eslint ^8.57.1 \|\| ^9 \|\| ^10`, `svelte ^3 \|\| ^4 \|\| ^5` |
| `typescript-eslint` | TypeScript ESLint rules | `^8.76.0` | `8.76.0` | `8.76.0` | Current | At latest stable; peer `eslint ^8.57 \|\| ^9 \|\| ^10`, `typescript >=4.8.4 <6.1.0` |
| `vitest` | Unit & integration runner | `^5.1.2` | `5.1.2` | `5.1.2` | Current | At latest stable; `engines.node: ^22.12.0 \|\| ^24 \|\| >=26` |
| `@playwright/test` | Chromium E2E runner | `^1.66.1` | `1.66.1` | `1.66.1` | Current | At latest stable |

## 3. Compatibility & Upgrade Decisions

### Updated: `@types/node` (`^24.0.0` -> `^26.6.12`)

- **Justification**: Repatho targets Node.js `26.15.1`. Updating `@types/node` from `24.19.5` to `26.6.12` removes the two-major-version mismatch between Node runtime globals (used in E2E harness, Playwright config, and Vitest) and type definitions.
- **Compatibility**: On npm, `@types/node@26.6.12` carries both `latest` and `ts5.9` dist-tags, confirming official compatibility with `typescript@5.9.3`. Verified cleanly with `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, and `npm run test:e2e`.

### Intentionally Held: `typescript` (`~5.9.3`)

- **`7.1.2` (`latest`)**: Directly incompatible with `typescript-eslint@8.76.0`, whose declared peer dependency range is `typescript: '>=4.8.4 <6.1.0'`, and transitions to TypeScript 7 (`tsgo`) breaking existing TypeScript compiler/tooling expectations.
- **`6.0.3`**: Category C major release introducing compiler option deprecations and changed implicit `types` defaults without any functional benefit to Repatho's MV3 build, WXT type generation, or Svelte 5 checks.
- **Recommendation**: Revisit `typescript` 6.x/7.x only when `typescript-eslint`, `wxt`, and `svelte-check` all declare aligned support in a coordinated Category C toolchain upgrade.

### Cleanup Verification

- All 15 direct packages in [`package.json`](../../package.json) are actively referenced by build scripts, ESLint/Svelte/Vite/WXT config, Chromium/Node test suites, or runtime UI components. Zero unused or redundant dependencies exist.
