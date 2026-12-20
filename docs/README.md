# Repatho Documentation

Welcome to the documentation for **Repatho – Every URL, your destination.**

## Index

| Document | Purpose |
|---|---|
| [Architecture](ARCHITECTURE.md) | System layers, separation of concerns, and data flow |
| [Domain Model](DOMAIN_MODEL.md) | Core entities, invariants, ID rules, and validation constraints |
| [URL Transformation](URL_TRANSFORMATION.md) | Origin matching, path prefixes, query rules, duplicate keys, loop prevention |
| [Chrome Integration](CHROME_INTEGRATION.md) | Manifest V3, DNR rule compilation, `DynamicRulesManager`, service worker lifecycle |
| [Configuration](CONFIGURATION.md) | Storage layout, `schemaVersion`, migrations, corrupted backup recovery, import/export |
| [UI/UX Guidelines](UI_UX_GUIDELINES.md) | Svelte 5 design system, Dark/Light theming, accessibility, component inventory, screenshots |
| [Development Guide](DEVELOPMENT_GUIDE.md) | Node.js `26.15.1` setup and concrete codebase modification recipes |
| [Testing](TESTING.md) | Unit, integration, Playwright E2E harness, and validation metrics |
| [Security & Permissions](SECURITY_AND_PERMISSIONS.md) | Least-privilege host access, sender checks, open-redirect & scheme safeguards |
| [Contributing](CONTRIBUTING.md) | Coding standards and pre-PR verification gate |
| [Requirements Traceability](REQUIREMENTS_TRACEABILITY.md) | Mapping of functional and compliance requirements to implementation & tests |
| [Google Chrome Web Store Compliance](GOOGLE_CHROME_WEB_STORE_COMPLIANCE.md) | Policy audit against official Google Chrome Web Store policies |
| [Chrome Web Store Release Checklist](CHROME_WEB_STORE_RELEASE_CHECKLIST.md) | Final release gate and Developer Dashboard prerequisites |
| [Chrome Web Store Publication Readiness](audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md) | Licensing, Store screenshot/promo asset verification, listing copy, and release readiness |
| [Multi-Pass Code Review](audits/MULTI_PASS_CODE_REVIEW.md) | Independent 7-pass review findings across architecture, functionality, security, performance, TS/Svelte, testing, and UI/a11y |
| [Dependency Freshness Audit](audits/DEPENDENCY_FRESHNESS_AUDIT.md) | Inventory, npm registry verification, peer compatibility, and upgrade policy for all direct & build packages |
| [Remediation Report](audits/REMEDIATION_REPORT.md) | Consolidated fixes, refactoring summary, dependency update results, added regression tests, and remaining technical debt |
| [Decision Records](decisions/README.md) | Architecture Decision Records (ADRs) |
