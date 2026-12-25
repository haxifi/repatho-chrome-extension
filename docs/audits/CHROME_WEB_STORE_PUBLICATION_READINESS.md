# Chrome Web Store Publication Readiness Report

**Product**: Repatho (`repatho`, `v1.0.0`)  
**Updated**: `2026-12-18`  
**Status**: Code, website, license, and ZIP package verified; manual Store asset formatting and publisher metadata remain prior to submission

---

## A. Licensing & Legal Metadata

- **Selected License**: PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`)
- **Official Source**: <https://polyformproject.org/licenses/noncommercial/1.0.0> (plain text verified from <https://polyformproject.org/licenses/noncommercial/1.0.0.txt>)
- **Root [`LICENSE`](../../LICENSE) File**: Exact verbatim official PolyForm Noncommercial License 1.0.0 text with no rewritten terms or invented copyright entities.
- **[`package.json`](../../package.json) & [`package-lock.json`](../../package-lock.json)**:
  - `"license": "PolyForm-Noncommercial-1.0.0"` declared and synchronized with `"private": true`.
- **Consistency Across Website & Documentation**: [`README.md`](../../README.md), [`PRIVACY.md`](../../PRIVACY.md), [`site/index.html`](../../site/index.html), [`site/privacy.md`](../../site/privacy.md), and [`site/privacy.html`](../../site/privacy.html) all accurately represent Repatho as free, non-commercial software licensed under PolyForm Noncommercial 1.0.0 with optional voluntary PayPal donations that grant no extra features or commercial rights.

---

## B. Single Shared Screenshot Directory & Chrome Web Store Compatibility

### 1. Canonical Shared Source of Truth

All five unmodified original images live **once** under [`site/resources/screenshots/`](../../site/resources/screenshots/) with zero duplicate copies across the repository (`resources/screenshot/` was removed cleanly after consolidating assets into `site/resources/screenshots/`). Both the standalone website (`site/index.html`) and Chrome Web Store submission preparation reference this single directory.

### 2. Shared Screenshot Inventory & CWS Compatibility Matrix

Google Chrome Web Store requirements (<https://developer.chrome.com/docs/webstore/images>):
- **Screenshots**: `1280 × 800` (preferred) or `640 × 400` px (`1.6000` aspect ratio), full-bleed with square corners, JPEG or 24-bit PNG (**no alpha channel**). Max `5` screenshots.
- **Small Promotional Tile**: Exact `440 × 280` px (`1.5714` aspect ratio), JPEG or 24-bit PNG (**no alpha channel**).

| File (`site/resources/screenshots/`) | Actual Dim | Aspect Ratio | File Size | PNG Format & Chunks | Website Usage | Unsatisfied CWS Requirements (Unmodified Original) |
|---|---|---:|---:|---|---|---|
| `Screenshot-1.png` | `2028 × 1413` | `1.4352` | `185,772 B` | 32-bit RGBA (`colorType: 6`), `sRGB`, `gAMA`, `pHYs` | Hero primary visual | Wrong aspect ratio (`1.4352` vs `1.6000`), oversize (`2028×1413` vs `1280×800`), includes alpha channel (`colorType: 6`) and ancillary `gAMA`/`pHYs` chunks |
| `Screenshot-2.png` | `1000 × 754` | `1.3263` | `68,171 B` | 32-bit RGBA (`colorType: 6`), `sRGB`, `gAMA`, `pHYs` | Showcase Card 3 (Import/Export) | Wrong dimensions (`1000×754` vs `1280×800` or `640×400`), wrong aspect ratio (`1.3263` vs `1.6000`), includes alpha channel and `gAMA`/`pHYs` |
| `Screenshot-3.png` | `511 × 400` | `1.2775` | `29,948 B` | 32-bit RGBA (`colorType: 6`), `sRGB`, `gAMA`, `pHYs` | Showcase Card 1 (Popup Controls) | Narrow width (`511 < 640`), wrong aspect ratio (`1.2775` vs `1.6000`), includes alpha channel and `gAMA`/`pHYs` |
| `Screenshot-4.png` | `841 × 282` | `2.9823` | `33,445 B` | 32-bit RGBA (`colorType: 6`), `sRGB`, `gAMA`, `pHYs` | Showcase Card 2 (Host Permissions) | Height `< 400` (`282 px`), wide crop aspect (`2.9823` vs `1.6000`), includes alpha channel and `gAMA`/`pHYs` |
| `Promotional-image.png` | `2037 × 727` | `2.8019` | `133,016 B` | 32-bit RGBA (`colorType: 6`), `sRGB`, `gAMA`, `pHYs` | Reserved for Store promo prep | Wrong dimensions/aspect (`2037×727` vs required `440×280`), includes alpha channel and `gAMA`/`pHYs` |

### 3. Additional Assets Needed at Upload Time

Without overwriting or duplicating the canonical files inside Git:
1. Export or render 24-bit RGB (no-alpha) `1280 × 800` / `640 × 400` screenshot uploads and a `440 × 280` Small Promo Tile outside the website root (or capture native `1280 × 800` Chrome screenshots) directly prior to uploading in the Chrome Web Store Developer Dashboard.
2. Optionally capture a Light Mode screenshot (`1280 × 800`) and Test URL Simulator output screenshot in Chrome so users can preview both Light and Dark themes.
3. Keep `docs/images/options-page.png` and `docs/images/popup.png` strictly scoped to internal documentation (`docs/UI_UX_GUIDELINES.md`, Playwright `UPDATE_SCREENSHOTS=1`).

---

## C. Chrome Web Store Listing Content & Policy Compliance

Reviewed against <https://developer.chrome.com/docs/webstore/program-policies/>, <https://developer.chrome.com/docs/webstore/>, and <https://developer.chrome.com/docs/webstore/program-policies/user-data-faq>:

- **Title**: `Repatho`
- **Tagline**: `Every URL, your destination.`
- **Short Description** *(112 characters, limit 132 — matches [`wxt.config.ts`](../../wxt.config.ts) / `manifest.json`)*:  
  `Every URL, your destination. Redirect configured source URLs to local or custom targets with hierarchical rules.`
- **Primary Category**: `Developer Tools` (`English`)
- **Store Icon**: `icons/icon-128.png` inside `.output/repatho-1.0.0-chrome.zip` (`128 × 128` PNG)

### Suggested Full Description

```text
Repatho — Every URL, your destination.

Repatho is a free Chrome extension for managing URL redirects, organizing rules hierarchically, and routing configured remote origins to local development servers or custom destinations.

Key Features
• Exact Origin & Path Prefix Boundaries: Matches exact scheme, hostname, port, and optional segment-boundary path prefixes (/app never affects /application).
• Path, Query & Auth Ticket Preservation: Replaces configured origins while keeping paths, URL hashes, duplicate parameters, and authentication tickets intact.
• Selective Query Rules: Replace mapped parameters only when present (replaceOnly) or explicitly remove specific query keys.
• Group -> Category -> Site Hierarchy: Organize rules cleanly and pause parent groups or categories without losing child settings.
• Loop & Conflict Protection + Test URL Simulator: Detects self-redirects, cycles, and duplicate sources before Chrome DNR registration, and previews rules in memory.
• Per-Origin Permissions & JSON Backups: Prompts host access only for configured source origins, lets you revoke permissions anytime, supports validated JSON import/export backups, and includes Light and Dark themes.

Free & Non-Commercial
Repatho is distributed free of charge for non-commercial use under the PolyForm Noncommercial License 1.0.0 with no subscriptions, ads, or paid plans. Optional PayPal donations help support development and maintenance without unlocking extra features or benefits.

Privacy & Local Operation
Rule configurations are stored locally via Chrome storage (`chrome.storage.local`). Active redirects execute natively inside Chrome via Declarative Net Request; Repatho collects zero browsing history or telemetry.
```

### Monetization, Privacy & Permission Declarations

- **Support Contact Email**: `<MAINTAINER_SUPPORT_EMAIL>` *(to be supplied by maintainer before submission)*
- **Public Privacy Policy URL**: `https://repatho.haxifi.workers.dev/privacy.html` *(after Cloudflare deployment + adding support email)*
- **Single Purpose Statement**:  
  *Redirect user-configured top-level (`main_frame`) browser navigations from specific source origins to local development servers or custom destination origins using Chrome Declarative Net Request rules.*
- **Monetization & Donation Compliance**: Declared accurately as free with voluntary external PayPal donations (`https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86`) that grant zero unlocked functionality or priority support; extension runtime never sends rules or user data to PayPal, while PayPal processes any submitted payment details directly under PayPal's own Privacy Statement.
- **Permission Justifications**:
  - `storage`: Persists user rules (`urm_config`), managed DNR rule IDs (`urm_managed_rule_ids`), recovery snapshots (`urm_corrupted_backup`), and theme (`urm_theme`) locally in `chrome.storage.local`.
  - `declarativeNetRequestWithHostAccess`: Executes local `main_frame` redirect transforms strictly on user-permitted origins without broad install-time host warnings.
  - `optional_host_permissions` (`http://*/*`, `https://*/*`): Requests access per configured source domain (`scheme://hostname/*`) on explicit user action; Chrome's DNR engine matches `main_frame` URLs natively inside the browser while Repatho never inspects or transmits live browsing traffic.

---

## D. Repository Independence & Clean Packaging

> **2026-12-25 Update**: The repository (`https://github.com/haxifi/repatho-chrome-extension`) is now publicly linked from the Options toolbar, `README.md`, `site/index.html`, and `site/privacy.html`. Formatted 24-bit RGB (no-alpha) Chrome Web Store assets now also reside in `public/google-store/` and are excluded from `.output/chrome-mv3/` and `.output/repatho-1.0.0-chrome.zip` via the `build:publicAssets` hook in [`wxt.config.ts`](../../wxt.config.ts).

- Zero personal filesystem paths, usernames, or unrelated project names across source, website, docs, and manifest.
- `.output/repatho-1.0.0-chrome.zip` (`wxt zip`) contains only compiled extension bundle files (excludes `public/google-store/`, `site/`, and `docs/`).

---

## E. Unresolved Compliance Questions & Required Manual Actions

1. **Support Contact Email**: Confirm and populate a monitored developer support email in the Chrome Web Store Developer Dashboard Account Settings as well as [`PRIVACY.md`](../../PRIVACY.md), [`site/privacy.md`](../../site/privacy.md), and [`site/privacy.html`](../../site/privacy.html).
2. **Deploy Public Privacy Policy**: Commit/push to `main` (or manually run **Deploy Repatho Site to Cloudflare Pages**) so `https://repatho.haxifi.workers.dev/privacy.html` is live before linking it in the Chrome Web Store Dashboard.
3. **Prepare Upload-Formatted Store Graphics**: Generate temporary 24-bit RGB (no-alpha) `1280 × 800` / `640 × 400` screenshot crops/frames and a `440 × 280` small promo tile (or capture native `1280 × 800` Dark + Light mode Chrome screenshots) from `site/resources/screenshots/` at submission time without altering/duplicating the repository files.
4. **Reviewer Notes for `optional_host_permissions`**: Include step-by-step reviewer instructions explaining how to test a local origin redirect and why `http://*/*` / `https://*/*` are optional (passing automated checks does not guarantee Chrome Web Store approval).
5. **Manual Chrome Web Store Submission**: Confirm developer registration, complete Store Dashboard disclosures, upload `.output/repatho-1.0.0-chrome.zip` and formatted Store graphics, and submit manually.
