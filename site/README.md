# Repatho Static Website & Privacy Portal

Standalone, zero-dependency static website for **Repatho – Every URL, your destination.**, designed for direct upload deployment to Cloudflare Pages and sharing a single canonical screenshot store with Chrome Web Store submission documentation.

## Directory Structure

```text
site/
├── index.html                  # Repatho landing page (features, showcase, privacy summary, donations)
├── privacy.html                # Static HTML Privacy Policy synchronized with privacy.md
├── privacy.md                  # Authoritative website & extension Privacy Policy copy
├── styles.css                  # Light/Dark CSS custom property system & responsive layout
├── README.md                   # Local preview, screenshot policy & Cloudflare Pages CI/CD guide
└── resources/
    └── screenshots/            # Single shared source of truth for website & Store review assets
        ├── Screenshot-1.png
        ├── Screenshot-2.png
        ├── Screenshot-3.png
        ├── Screenshot-4.png
        └── Promotional-image.png
```

## Shared Screenshot Strategy

- The original PNG screenshots live once in `site/resources/screenshots/` for the static website (`index.html`), while formatted 24-bit RGB (no-alpha) Chrome Web Store marketing exports are stored under `public/google-store/` and internal docs captures live under `docs/images/`.
- Landing page visuals (`Screenshot-1.png` in Hero, `Screenshot-2.png` through `Screenshot-4.png` in the Showcase gallery) preserve native aspect ratios directly in static HTML/CSS.
- `wxt.config.ts` excludes `public/google-store/` from `.output/chrome-mv3/` and the release ZIP via the `build:publicAssets` hook so store marketing assets never bloat the runtime extension package.
- Exact Chrome Web Store resize/padding/alpha requirements (`1280×800` / `640×400` and `440×280` 24-bit RGB without alpha) are tracked in `docs/audits/CHROME_WEB_STORE_PUBLICATION_READINESS.md`.

## Local Preview (No Dependencies Required)

Serve the `site/` folder locally without npm packages or build steps:

```bash
cd site
python -m http.server 8080
```

Then visit `http://localhost:8080/`.

## Light & Dark Theme System

- **Dark Mode Default & Persistence**: Dark Mode is applied by default on the first visit (including when no preference is stored in `localStorage` or browser settings). Selecting the header Sun/Moon button persists `'light'` or `'dark'` in `localStorage` (`repatho-site-theme`), updates `<meta name="theme-color">`, syncs across open tabs via `storage` events, and announces theme transitions cleanly.
- **No Initial Flash**: A small inline `<script>` in `<head>` applies `data-theme` before first paint, while `html.theme-ready` enables smooth transitions post-mount.

## Updating the Privacy Policy

1. Keep extension data disclosures aligned with [root `PRIVACY.md`](../PRIVACY.md).
2. Update [`site/privacy.md`](privacy.md) first as the Markdown source.
3. Update [`site/privacy.html`](privacy.html) so all sections, tables, non-commercial/PayPal disclosures, and contact notices remain synchronized.
4. Once a monitored developer contact email is finalized for Chrome Web Store publication, replace the `[MAINTAINER ACTION REQUIRED]` notice in Section 7 across `privacy.md`, `privacy.html`, and root `PRIVACY.md`.

## Cloudflare Pages Deployment & CI/CD

- **Cloudflare Project Name**: `repatho`
- **Public Website URL**: <https://repatho.haxifi.workers.dev/>
- **Published Directory**: `./site`
- **Workflow File**: [`.github/workflows/deploy-site.yml`](../.github/workflows/deploy-site.yml)

### Required GitHub Repository Secrets

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

### Automatic & Manual Triggers

- **Automatic**: Pushes to `main` modifying `site/**` or `.github/workflows/deploy-site.yml`.
- **Manual**: **GitHub Actions → Deploy Repatho Site to Cloudflare Pages → Run workflow**.
- **Manual CLI Equivalent (from repository root)**:
  ```bash
  npx wrangler pages deploy ./site --project-name=repatho --branch=main
  ```

## Troubleshooting Deployments

- **Authentication errors (`10000` / invalid token)**: Verify in Repository Settings → Secrets and variables → Actions that `CLOUDFLARE_API_TOKEN` has `Cloudflare Pages: Edit` permission for the target account and `CLOUDFLARE_ACCOUNT_ID` matches that account.
- **Project not found**: Confirm the Cloudflare Pages project is named `repatho` under the configured `CLOUDFLARE_ACCOUNT_ID`.
- **Broken assets or 404 on `/privacy.html`**: Ensure the deploy root is `./site` so `index.html`, `privacy.html`, `styles.css`, and `resources/screenshots/*` upload cleanly with no build step.
- **Workflow did not trigger automatically**: Confirm commits touched `site/**` or `.github/workflows/deploy-site.yml` on branch `main`, or trigger manually via `workflow_dispatch`.
