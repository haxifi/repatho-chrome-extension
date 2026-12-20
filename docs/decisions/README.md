# Architecture Decision Records (ADRs)

This directory records key technical, architectural, and compliance decisions for **Repatho**.

---

## ADR-001: Svelte 5 (Runes) Frontend with Framework-Independent Core

- **Date**: 2026-12-18
- **Status**: Accepted & Implemented
- **Context**: Chrome Extension Popup and Options surfaces benefit from minimal runtime overhead, strict compile-time reactivity, and clear separation between UI presentation and browser/domain logic.
- **Decision**:
  1. Keep `src/domain/`, `src/application/`, and `src/infrastructure/` framework-independent (zero Svelte or DOM imports, with `src/domain/` also free of `chrome.*` APIs).
  2. Implement the Options and Popup presentation layer in **Svelte 5** using runes (`$state`, `$derived`, `$props`, `$effect`) in `src/stores/*.svelte.ts` and `src/components/*.svelte`.
  3. Enforce strict TypeScript (`strict: true`, `no-explicit-any: error`) verified via `svelte-check` and `eslint-plugin-svelte`.
- **Consequences**: Small extension bundle footprint, fast Popup startup, deterministic unit/integration testing in Node/Vitest without browser DOM overhead, and clean reactive state synchronization across views.

---

## ADR-002: Exact-Origin `regexFilter` and `replaceOnly: true` Query Semantics in Chrome DNR

- **Date**: 2026-12-18
- **Status**: Accepted & Verified in Chromium
- **Context**: Chrome `declarativeNetRequest` `urlFilter` (`||example.com`) implicitly matches subdomains (`sub.example.com`) and ignores scheme boundaries unless explicitly anchored. Additionally, `queryTransform.addOrReplaceParams` defaults to `replaceOnly: false`, which inserts missing parameters.
- **Decision**:
  1. Compile each active `RedirectSite` into an RE2-compatible `regexFilter` anchoring exact `scheme`, `hostname`, optional default port (`:80` / `:443`) or explicit non-default port, and segment-boundary `matchPathPrefix` (`(?:[/?#]|$)`).
  2. Set `replaceOnly: true` on all `addOrReplaceParams` items (requiring Chrome 94+).
  3. Align `UrlTransformer.ts` with Chromium's verified `declarativeNetRequest` duplicate-key behavior: when a mapped key appears multiple times in the original URL, only the first occurrence is replaced and subsequent occurrences are preserved.
  4. Explicitly set `redirect.transform.port` (`target.port`, using `""` when default) so explicit ports on the source origin are cleanly stripped when redirecting to standard ports.
- **Consequences**: Test URL simulation matches live Chromium DNR redirects verbatim without false positives across subdomains or path prefixes like `/app` vs `/application`.

---

## ADR-003: Least-Privilege Permissions via `declarativeNetRequestWithHostAccess` + `optional_host_permissions`

- **Date**: 2026-12-18
- **Status**: Accepted
- **Context**: Standard `declarativeNetRequest` triggers broad install-time permission warnings, while static `host_permissions: ["*://*/*"]` triggers in-depth store review and grants upfront access to all websites before the user configures any rules.
- **Decision**:
  1. Declare `permissions: ["storage", "declarativeNetRequestWithHostAccess"]` and `optional_host_permissions: ["http://*/*", "https://*/*"]` with `minimum_chrome_version: "102"`.
  2. Request host access per specific configured source origin (`scheme://hostname/*`) only in direct response to explicit user interaction.
  3. Enforce runtime permission checks in `DynamicRulesManager.sync()` so denied or revoked permissions immediately exclude affected rules from Chrome DNR.
  4. Provide an in-app Host Permissions manager in Options so users can inspect and revoke granted origins at any time.
- **Consequences**: Zero host permissions granted on installation; transparent, user-controlled permission grants aligned with Chrome Web Store policies.

---

## ADR-004: Centralized Dark/Light Theme Persistence Isolated from Rule Configuration (`urm_theme`)

- **Date**: 2026-12-18
- **Status**: Accepted & Implemented
- **Context**: Repatho defaults to Dark Mode and supports switching to Light Mode across Options and Popup without polluting portable rule JSON exports or breaking `RedirectConfiguration` schema validation.
- **Decision**:
  1. Store the UI theme preference under a dedicated `chrome.storage.local` key (`urm_theme`) mirrored to `localStorage` (`repatho-theme`) for zero-flash synchronous paint in `main.ts`.
  2. Centralize all surface, typography, status, and brand color tokens (`#0067C0` Light / `#0078D4` & `#38BDF8` Dark) in `src/assets/tailwind.css` via `[data-theme="dark"]` and `[data-theme="light"]`.
- **Consequences**: Exported rule configurations remain purely rule-focused and team-portable while Options and Popup synchronize theme switches across browser restarts and open tabs.
