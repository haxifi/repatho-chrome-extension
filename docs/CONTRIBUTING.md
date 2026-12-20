# Contributing to Repatho

## Environment

Use **Node.js `26.15.1`** (as specified in [`.nvmrc`](../.nvmrc) and [`package.json`](../package.json)) and follow the setup steps in [Development Guide](DEVELOPMENT_GUIDE.md).

## Coding Standards

1. **Strict TypeScript**: `any` is forbidden by ESLint (`@typescript-eslint/no-explicit-any: error`); keep `tsconfig.json` strict flags enabled.
2. **Framework Boundaries**: Never import Svelte or `chrome.*` inside `src/domain/`, and never import Svelte inside `src/application/` or `src/infrastructure/`.
3. **Svelte 5 Runes**: Use `$state`, `$derived`, `$props`, `$effect`, `SvelteSet`, and `SvelteMap`. Do not introduce legacy Svelte 4 store patterns.
4. **Domain Validation & Security**: All URL and configuration inputs must be validated through `UrlValidator.ts` and `ConfigurationMigrator.ts`.
5. **Theming Consistency**: Use centralized semantic CSS tokens from [`src/assets/tailwind.css`](../src/assets/tailwind.css) so all UI surfaces support both Dark and Light themes.

## Pre-PR Verification Checklist

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Update relevant documents in `docs/` (`REQUIREMENTS_TRACEABILITY.md`, `GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`, `ARCHITECTURE.md`) whenever behavior, schemas, or permissions change.
