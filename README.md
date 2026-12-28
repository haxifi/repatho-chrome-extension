# Repatho

**Every URL, your destination.**

Repatho is a local-first Chrome Manifest V3 extension that automatically redirects configured remote URLs to local development servers or custom destinations while preserving paths, URL fragments, query parameters, and authentication tickets.

## Key Capabilities

- **Exact Origin & Segment-Boundary Matching**: Matches exact protocol, hostname, and port without implicit subdomain matching, plus optional segment-boundary path prefix rules (`/app` matches `/app/login`, never `/application/login`).
- **Path, Fragment & Query Preservation**: Replaces only the configured origin while preserving the path, `#hash`, unrelated query parameters, and dynamic authentication tickets.
- **Selective Static Query Transformation**: Replaces configured parameters only when already present (`replaceOnly: true`), removes specified parameters, and preserves unrelated duplicate keys.
- **Hierarchical Rule Management**: Organizes redirects in a `Group → Category → Site` tree with non-destructive parent enable/disable inheritance.
- **Redirect Loop & Conflict Protection**: Blocks self-redirects, multi-hop redirect cycles, and duplicate active source rules before registering Chrome `declarativeNetRequest` rules.
- **Built-in Simulator & Least-Privilege Permissions**: Includes a local Test URL Simulator and requests `optional_host_permissions` per configured source domain on explicit user action, with an in-app permission manager to inspect or revoke access at any time.
- **100% Local Persistence & Portability**: Versioned `chrome.storage.local` persistence with schema migration, corrupted-data backup recovery, validated JSON import/export, and persisted Dark/Light theme support (Dark Mode by default).

## Tech Stack

- **Extension Framework**: WXT (`0.21.5`), Chrome Manifest V3 (`chrome.declarativeNetRequest`, `chrome.storage.local`)
- **UI**: Svelte 5 (Runes), Tailwind CSS v4, Vite
- **Language & Quality**: Strict TypeScript, `svelte-check`, ESLint (`eslint-plugin-svelte`), Vitest, Playwright

## Requirements

- **Node.js**: `26.15.1` (pinned in [`.nvmrc`](.nvmrc) and `package.json` `engines.node`)
- **npm**: bundled with Node.js `26.15.1`
- **Browser**: Google Chrome or Chromium (`102` or newer) for loading the unpacked extension and running E2E tests

## Getting Started

```bash
node --version   # Expect v26.15.1
npm --version
npm ci
```

## Development Commands

All scripts are defined in [`package.json`](package.json):

```bash
npm run dev               # Start WXT development mode
npm run lint              # Run ESLint across TypeScript and Svelte files
npm run typecheck         # Run svelte-check with strict TypeScript config
npm test                  # Run all Vitest unit and integration suites
npm run test:unit         # Run unit tests only
npm run test:integration  # Run integration tests only
npm run test:watch        # Run Vitest in watch mode
npm run build             # Build production Chrome MV3 extension into .output/chrome-mv3
npm run test:e2e          # Run Playwright Chromium E2E tests against the built extension
npm run build:zip         # Package release ZIP into .output/repatho-1.0.0-chrome.zip
```

> **Note**: On Windows systems where PowerShell execution policies block `npm.ps1`, run `npm.cmd` in place of `npm`. Before running `npm run test:e2e` on a fresh machine, install Playwright Chromium once (`npx playwright install chromium`) and run `npm run build`.

## Installation in Chrome

### Option 1: Chrome Web Store

Install Repatho directly from the [Chrome Web Store](https://chromewebstore.google.com/detail/repatho/jlomhgopgmgjlfahacohhpbnppiaoifa).

### Option 2: Load Unpacked (Development Build)

1. Build the extension with `npm run build`.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `.output/chrome-mv3`.

> Chrome Web Store marketing images in `public/google-store/` are automatically excluded from `.output/chrome-mv3/` and the release ZIP via `wxt.config.ts`.

## Documentation

Full technical, architecture, UX, testing, and compliance documentation lives in [`docs/`](docs/README.md):

- [Documentation Index](docs/README.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Domain Model](docs/DOMAIN_MODEL.md)
- [URL Transformation Engine](docs/URL_TRANSFORMATION.md)
- [Chrome Integration](docs/CHROME_INTEGRATION.md)
- [Configuration & Storage](docs/CONFIGURATION.md)
- [UI/UX Guidelines](docs/UI_UX_GUIDELINES.md)
- [Development Guide](docs/DEVELOPMENT_GUIDE.md)
- [Testing Strategy](docs/TESTING.md)
- [Security & Permissions](docs/SECURITY_AND_PERMISSIONS.md)
- [Requirements Traceability](docs/REQUIREMENTS_TRACEABILITY.md)
- [Google Chrome Web Store Compliance Audit](docs/GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md)
- [Chrome Web Store Release Checklist](docs/CHROME_WEB_STORE_RELEASE_CHECKLIST.md)
- [Architecture Decision Records](docs/decisions/README.md)

## Privacy and Permissions

Repatho stores all rule configurations, managed rule IDs, backups, and theme preferences locally in `chrome.storage.local` and makes zero telemetry or analytics requests. Host permissions are requested per configured source origin on explicit user action via `optional_host_permissions`. See [`PRIVACY.md`](PRIVACY.md) and [`docs/SECURITY_AND_PERMISSIONS.md`](docs/SECURITY_AND_PERMISSIONS.md) for full details.

## Contribution Guidelines

Please review [`docs/CONTRIBUTING.md`](docs/CONTRIBUTING.md) and ensure `lint`, `typecheck`, `test`, `build`, and `test:e2e` pass before submitting changes.

## License

Repatho is licensed under the **PolyForm Noncommercial License 1.0.0** (`PolyForm-Noncommercial-1.0.0`).

- Commercial use, commercial redistribution, and commercial exploitation are **not permitted** under this license.
- The license does not grant commercial redistribution or commercial exploitation rights.
- Complete terms are provided in [`LICENSE`](LICENSE) (official source: https://polyformproject.org/licenses/noncommercial/1.0.0).

## Support

Repatho is a free, non-commercial personal project with no subscriptions, advertisements, or paid plans. The source repository is available on [GitHub](https://github.com/haxifi/repatho-chrome-extension) (also linked directly from the Options toolbar). If you find Repatho useful, you may optionally support ongoing development, maintenance, and infrastructure via [PayPal](https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86). Donations are completely voluntary, do not unlock extra features, privileges, or priority support, and any details entered on PayPal are processed directly by PayPal under PayPal's Privacy Statement.
