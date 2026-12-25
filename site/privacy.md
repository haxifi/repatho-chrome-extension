# Privacy Policy — Repatho

*Last updated: 2026-12-25*

**Repatho (Every URL, your destination.)** is a Chrome Manifest V3 extension that operates locally inside your web browser. This Privacy Policy covers the Repatho Chrome extension and its static informational website (`https://repatho.haxifi.workers.dev/`).

## 1. Information Repatho Accesses

- **Redirect Rule Configuration**: Group names, category names, site names, source and target base URLs, optional path prefixes, static query parameter mappings, query removal keys, and extension preferences entered by the user.
- **Navigation URLs (Local Matching Only)**: When you grant optional host permission for a configured source origin, Chrome's built-in `declarativeNetRequest` engine evaluates top-level (`main_frame`) navigation URLs locally inside the browser to execute your redirect rules. Repatho's background script does **not** intercept, log, read, or inspect live navigation traffic or authentication tickets.
- **Test URL Simulator Input**: Any URL you paste into the Options page simulator is evaluated purely in memory inside the browser UI and is never saved or transmitted.

## 2. Information Repatho Stores

### Chrome Extension Storage (On Device Only)

All persisted extension data is stored exclusively on your device in Chrome's local extension storage (`chrome.storage.local`), plus an extension-origin `window.localStorage` theme mirror:

- `urm_config`: Your hierarchical redirect rules and extension settings.
- `urm_managed_rule_ids`: Numeric dynamic rule IDs managed by Repatho in `chrome.declarativeNetRequest`.
- `urm_corrupted_backup`: A local recovery snapshot preserved only if stored configuration data fails validation, preventing accidental data loss.
- `urm_theme`: Your local UI appearance preference (`dark` or `light`).
- `repatho-theme` (`window.localStorage`): A synchronous local copy of `dark` or `light` scoped to Repatho's own extension origin so the UI renders the chosen theme immediately on open without a flash.

### Static Informational Website Storage

- `repatho-site-theme` (`window.localStorage`): Stored solely in your browser if you toggle Light/Dark mode on this website (`https://repatho.haxifi.workers.dev/`). This website sets no analytics cookies and performs no client-side tracking.

## 3. How URL Transformations Work

All URL matching and transformations run locally on your device:

- Active navigation redirects are compiled into Chrome `declarativeNetRequest` dynamic rules and executed natively by Chrome.
- Origin replacement, path preservation, fragment preservation, static query parameter replacement (`replaceOnly`), and query removal occur locally without external lookups.

## 4. Browsing Activity, External Transmission & Third Parties

- **No browsing activity collection**: Repatho does not collect, retain, log, or profile browsing history, visited URLs, cookies, or authentication tickets.
- **No external transmission by extension logic**: Repatho makes zero background network requests to external servers, backend APIs, telemetry endpoints, or analytics services.
- **No analytics or advertising SDKs**: Repatho includes no telemetry libraries, advertising networks, tracking pixels, or data brokers. User data is never sold, shared, or read by humans.
- **Local Export Only**: Exporting configuration writes a JSON file to your local machine only when explicitly triggered by you.
- **Static Website Hosting Infrastructure**: Visiting `https://repatho.haxifi.workers.dev/` involves standard HTTP/TLS delivery by Cloudflare as the static hosting provider.

## 5. Project Nature and Donations

Repatho is an independently developed, non-commercial personal project distributed free of charge under the PolyForm Noncommercial License 1.0.0 (`https://polyformproject.org/licenses/noncommercial/1.0.0`).

All features are available without payment. The project does not offer subscriptions, premium functionality, advertising, or paid plans.

Users may optionally make voluntary donations to support ongoing development, maintenance, and infrastructure expenses.

Donations are entirely voluntary and do not provide access to additional functionality, special privileges, priority support, or any other benefits.

Donations do not affect how the extension operates or how user data is processed.

### Third-Party Donation Provider (PayPal)

- Repatho includes optional donation links pointing directly to **PayPal** (`https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86`) in the extension Options toolbar and on this website.
- Clicking a donation link is strictly user-initiated and opens PayPal's external website in your browser. Repatho's extension code does not process payment information directly and does not transmit extension rules, URLs, or storage values to PayPal.
- If you choose to interact with PayPal or complete a donation, any personal, billing, or payment information you submit is collected and processed directly by PayPal under PayPal's own Privacy Statement and terms (donations are therefore not represented as anonymous).
- **Source Repository Link**: The Options toolbar and this website also include optional external links to the official GitHub repository (`https://github.com/haxifi/repatho-chrome-extension`). Clicking them is strictly user-initiated and transmits no extension rules, URLs, or storage data.

## 6. Deleting Your Data & Managing Permissions

- **Delete individual or all rules**: Use the Delete controls in the Repatho Options page, or clear extension storage via Chrome Settings.
- **Manage or revoke host permissions**: Open **Permissions** in the Repatho Options page to inspect and revoke any granted host origin, or manage site access anytime under `chrome://extensions`.
- **Complete removal**: Uninstalling Repatho from Chrome permanently deletes all `chrome.storage.local` data and registered dynamic rules. You can also clear `repatho-site-theme` anytime via browser site storage settings.

## 7. Developer Contact & Public Hosting Status

- **Developer Contact**: `[MAINTAINER ACTION REQUIRED: Supply a monitored publisher support email address before Chrome Web Store submission.]`
- **Public Privacy Policy Hosting**: Published as a standalone static page synchronized with this document for Chrome Web Store listing verification.
