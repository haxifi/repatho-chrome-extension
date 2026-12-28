# Privacy Policy — Repatho

*Last updated: 2026-12-25*

**Repatho (Every URL, your destination.)** operates entirely locally inside your web browser.

## 1. Information Repatho Accesses

- **Redirect Rule Configuration**: Group names, category names, site names, source and target base URLs, optional path prefixes, static query parameter mappings, query removal keys, and extension preferences entered by the user.
- **Navigation URLs (Local Matching Only)**: When you grant optional host permission for a configured source origin, Chrome's built-in `declarativeNetRequest` engine evaluates top-level (`main_frame`) navigation URLs locally inside the browser to execute your redirect rules. Repatho's background script does **not** intercept, log, read, or inspect live navigation traffic or authentication tickets.
- **Test URL Simulator Input**: Any URL you paste into the Options page simulator is evaluated purely in memory inside the browser UI and is never saved or transmitted.

## 2. Information Repatho Stores

All persisted data is stored exclusively on your device in Chrome's local extension storage (`chrome.storage.local`), plus an extension-origin `window.localStorage` theme mirror:

- `urm_config`: Your hierarchical redirect rules and extension settings.
- `urm_managed_rule_ids`: Numeric dynamic rule IDs managed by Repatho in `chrome.declarativeNetRequest`.
- `urm_corrupted_backup`: A local recovery snapshot preserved only if stored configuration data fails validation, preventing accidental data loss.
- `urm_theme`: Your local UI appearance preference (`dark` or `light`).
- `repatho-theme` (`window.localStorage`): A synchronous local copy of `dark` or `light` scoped to Repatho's own extension origin so the UI renders the chosen theme immediately on open without a flash.

## 3. How URL Transformations Work

All URL matching and transformations run locally on your device:

- Active navigation redirects are compiled into Chrome `declarativeNetRequest` dynamic rules and executed natively by Chrome.
- Origin replacement, path preservation, fragment preservation, static query parameter replacement (`replaceOnly`), and query removal occur locally without external lookups.

## 4. Browsing Activity, External Transmission & Third Parties

- **No browsing activity collection**: Repatho does not collect, retain, log, or profile browsing history, visited URLs, cookies, or authentication tickets.
- **No external transmission by extension logic**: Repatho makes zero background network requests to external servers, backend APIs, telemetry endpoints, or analytics services.
- **No analytics or advertising SDKs**: Repatho includes no telemetry libraries, advertising networks, tracking pixels, or data brokers. User data is never sold, shared, or read by humans.
- **Local Export Only**: Exporting configuration writes a JSON file to your local machine only when explicitly triggered by you.

## 5. Project Nature and Donations

Repatho is an independently developed, non-commercial personal project distributed free of charge under the PolyForm Noncommercial License 1.0.0 (`LICENSE`). All features are available without payment, subscriptions, advertisements, or paid plans.

- **Voluntary PayPal Donations**: Both the Repatho Options toolbar and informational website include an optional link to **PayPal** (`https://www.paypal.com/donate/?hosted_button_id=ZA5GELKLCPQ86`) to help support development, maintenance, and infrastructure expenses.
- **No Unlocked Features & No Extension Data Sent**: Donations are entirely voluntary, grant zero additional functionality, privileges, or priority support, and do not transmit extension rules, URLs, or storage data to PayPal.
- **Third-Party Processing**: Clicking the donation link opens PayPal's external page in your browser, where any information you enter is governed directly by PayPal's Privacy Statement and terms.
- **Source Repository Link**: The Options toolbar also includes an optional external link to the official GitHub repository (`https://github.com/haxifi/repatho-chrome-extension`). Clicking it is strictly user-initiated, opens GitHub in a new tab, and sends no extension rules, URLs, or storage data.

## 6. Deleting Your Data & Managing Permissions

- **Delete individual or all rules**: Use the Delete controls in the Repatho Options page, or clear extension storage via Chrome Settings.
- **Manage or revoke host permissions**: Open **Permissions** in the Repatho Options page to inspect and revoke any granted host origin, or manage site access anytime under `chrome://extensions`.
- **Complete removal**: Uninstalling Repatho from Chrome permanently deletes all `chrome.storage.local` data and registered dynamic rules.

## 7. Developer Contact & Public Policy Hosting

- **Developer Contact**: Configure an active support email address and/or issue tracker URL before submitting to the Chrome Web Store Developer Dashboard (tracked as a mandatory release prerequisite in [Chrome Web Store Release Checklist](docs/CHROME_WEB_STORE_RELEASE_CHECKLIST.md)).
- **Public Privacy Policy URL**: Host this `PRIVACY.md` at a publicly accessible HTTPS URL to supply in the Chrome Web Store Developer Dashboard Privacy tab before publication.
