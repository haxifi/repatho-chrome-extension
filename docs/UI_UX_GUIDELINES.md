# UI/UX Guidelines

Repatho uses **Svelte 5** (runes) with **Tailwind CSS v4** and centralized CSS design tokens (`src/assets/tailwind.css`) to deliver a refined, minimal interface across both **Dark Mode** (default) and **Light Mode**.

## 1. Visual Design System & Theming

- **Default Theme & Persistence**:
  - Starts in **Dark Mode** (`[data-theme="dark"]`) on a fresh installation.
  - Persists user preference in `chrome.storage.local` (`urm_theme`) mirrored to `localStorage` (`repatho-theme`) for zero-flash startup and cross-view synchronization between Options and Popup.
  - Theme toggle displays a **Sun** icon in Dark Mode (to switch to Light Mode) and a **Moon** icon in Light Mode (to switch to Dark Mode).
- **Surface Elevation Hierarchy**:
  - **Dark Mode**: Canvas `#111419`, Shell/Sidebar `#161A21`, Cards `#1C212A`, Modals `#1E242E`, Nested Wells `#232A36`, Inputs `#14181F` with hairline borders.
  - **Light Mode**: Canvas `#F5F7FA`, Shell/Sidebar/Cards `#FFFFFF`, Nested Wells `#F8FAFC` / `#F1F5F9`.
- **Brand & Interactive Accent Tokens**:
  - Primary Interactive Accent: `#0067C0` (Light Mode) / `#0078D4` (Dark Mode fills) with `#38BDF8` accent text and focus indicators in Dark Mode.
  - Applied consistently across checkboxes (`.repatho-checkbox`), switches, primary buttons (`.repatho-btn-primary`), active rule counts, selected tree items, and focus rings.
- **Semantic Status Tokens**:
  - **Active / Enabled**: `--status-success-*`
  - **Inherited Pause / Missing Permission / Warning**: `--status-warning-*`
  - **Conflict / Loop / Destructive Action**: `--status-danger-*`
  - **Disabled / Neutral**: `--status-neutral-*`

## 2. Application Icon & Layout

- **Brand Icon (`RepathoLogo.svelte`, `public/icons/icon.svg`, `public/icons/icon-*.png`)**:
  - Geometric origin-to-destination route-shift mark on a `#0067C0` rounded tile: hollow origin ring, smooth S-curve transformation path, luminous destination beacon, and muted parallel URL track bars.
- **Options Page** (`entrypoints/options/App.svelte`, `open_in_tab: true`):
  - Top-right toolbar order (left to right): Status & notification controls (`N active rule(s)`, `In-app Notices`, `Redirects Enabled/Paused`, `Permissions (N)`), `Import / Export`, Theme switch (Sun/Moon), GitHub repository icon link (`"View on GitHub"` tooltip), and PayPal `Donate` button (rightmost, `"Support Repatho"` tooltip).
  - Responsive split workspace (`lg:flex-row`): `420px`-wide (`lg:w-[420px]`) full-height `SidebarTree` on the left; `SiteEditor` (or summary dashboard) + `TestUrlPanel` on the right (`min-w-0 flex-1`).
- **Popup** (`entrypoints/popup/App.svelte`, `348px` width):
  - Compact status view synchronized with the active theme, showing global Active/Paused badge, global switch, Active Rules / Enabled Sites KPI cards, diagnostic alerts, and `Open Configuration & Rules` shortcut.

## 3. Accessibility, States & Interactions

- **Semantic Controls & Contrast**: Switches use `role="switch"` and `aria-checked`; collapsible tree nodes expose `aria-expanded`; semantic button tokens (`--status-success-solid`, `--status-warning-solid`) and muted text/switch colors meet WCAG AA contrast requirements across Dark and Light themes; CSS respects `prefers-reduced-motion` and `forced-colors: active`.
- **Dialog Focus & Keyboard Navigation**: Modals share [`modalDialog`](../src/utils/dialogA11y.ts) (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`, `Tab`/`Shift+Tab` focus trapping, topmost-modal `Escape` dismissal, and focus restoration).
- **Live Regions & Form Feedback**: Persistent `aria-live="polite"` containers announce notices, theme changes, and Test URL simulator output; forms use `novalidate` paired with inline `aria-invalid` / combined `aria-describedby` help+error references, focus placement on the first invalid control, `role="alert"` error summaries, dismissible error banners, and stable keyed Svelte `{#each}` rows.
- **Search & Status Clarity**: Sidebar search filters groups (including descriptions), categories, and sites (including path prefixes) while temporarily expanding matching collapsed branches; blocked badges reflect all non-warning conflicts (`SELF_REDIRECT`, `REDIRECT_LOOP`, `DUPLICATE_SOURCE`), and the Test URL Simulator displays explicit `No Change` status when a match produces no redirect.
- **Inherited State Clarity**: Disabling a Group, Category, or Global switch dims child labels while keeping child toggles visually distinct and displaying explicit `Inherited Off` / `Group Off` / `Category Off` / `Global Off` badges plus explanatory banners in `SiteEditor`.
- **Destructive Safety**: Deleting Groups, Categories, Sites, or overwriting configuration on JSON import requires explicit confirmation.

## 4. Captured Production Screenshots

### Options Page

![Repatho Options Page](images/options-page.png)

### Extension Popup

![Repatho Popup](images/popup.png)
