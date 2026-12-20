# Chrome Web Store Release Checklist

> **Important**: Completing this internal checklist verifies technical readiness and policy alignment based on current documentation, but **does not guarantee Google approval**. Only Google's Chrome Web Store review team makes the final determination.

## 1. Automated Technical & Security Gate (Verified Locally)

- [x] **Manifest V3 & Minimum Chrome Version**: `manifest_version: 3`, `minimum_chrome_version: "102"` in `.output/chrome-mv3/manifest.json`.
- [x] **Consistent Branding**: `Repatho` (`Every URL, your destination.`) and redesigned geometric icon assets across manifest, Options, Popup, README, and package metadata.
- [x] **Frontend Stack & Quality Gate**: Svelte 5 (Runes), Tailwind CSS v4, `svelte-check` (`0` errors), and `eslint .` (`0` errors) pass.
- [x] **Least-Privilege Permissions**: `storage`, `declarativeNetRequestWithHostAccess`, and `optional_host_permissions: ["http://*/*", "https://*/*"]` (zero upfront host access).
- [x] **Permission Denial & Revocation**: Denied host permissions never activate DNR rules; in-app `PermissionsModal` allows revoking granted origins.
- [x] **No Remotely Hosted Code**: Production bundle verified free of `eval()`, `new Function()`, remote JS imports, and remote analytics/telemetry requests.
- [x] **No Vulnerabilities**: `npm audit --omit=dev` reports `0` vulnerabilities.
- [x] **Internal Message Security**: `entrypoints/background.ts` enforces `sender.id === chrome.runtime.id` and typed message validation.
- [x] **Full Test Suite Passing**: Unit tests (`tests/unit`), Integration tests (`tests/integration`), and real Chromium Playwright E2E (`tests/e2e`) pass after final edits.
- [x] **Release ZIP Packaged**: `.output/repatho-1.0.0-chrome.zip` generated via `npm run build:zip`.

## 2. Mandatory Developer Actions in Chrome Web Store Dashboard

These items cannot be completed offline and **must** be executed by the publisher before clicking **Submit for review**:

- [ ] **Host `PRIVACY.md` at a public HTTPS URL**: Publish [`site/privacy.html`](../site/privacy.html) (synchronized with [`site/privacy.md`](../site/privacy.md) and [`PRIVACY.md`](../PRIVACY.md)) at the standalone public URL and enter that exact URL in the Developer Dashboard **Privacy** tab.
- [ ] **Add Verified Support Email / Contact**: Configure a monitored developer contact email in Chrome Web Store Account Settings and update [`PRIVACY.md`](../PRIVACY.md) Section 7, [`site/privacy.md`](../site/privacy.md), and [`site/privacy.html`](../site/privacy.html) with that contact address.
- [ ] **Complete Privacy Disclosures**: Declare accurately that Repatho does **not** collect, sell, or transmit browsing history or personal data, and certifies compliance with the **Limited Use** policy.
- [ ] **Supply Single Purpose & Permission Justifications**:
  - Single purpose: *"Redirect browser main-frame navigations between user-configured source origins and custom target origins."*
  - Justify `storage`, `declarativeNetRequestWithHostAccess`, and `optional_host_permissions` as documented in [`GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md`](GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md).
- [ ] **Upload Store Assets**:
  - Upload `.output/repatho-1.0.0-chrome.zip`.
  - Use the canonical shared images under [`site/resources/screenshots/`](../site/resources/screenshots/) (`Screenshot-1.png`, `Screenshot-2.png`, `Screenshot-3.png`, `Screenshot-4.png`, and `Promotional-image.png`) to prepare upload-ready `1280×800` / `640×400` and `440×280` 24-bit RGB (no-alpha) assets alongside `icons/icon-128.png`, addressing the dimension/alpha gaps documented in [`audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md`](audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md).
- [ ] **Add Reviewer Testing Instructions**: Provide step-by-step testing instructions showing how to create a Group/Category/Site, approve the per-origin host permission prompt, test with the built-in Simulator, and verify main-frame redirection.
