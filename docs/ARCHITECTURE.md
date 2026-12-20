# Architecture

## Overview

Repatho follows a strict layered architecture that isolates pure domain logic and Chrome API orchestration from the **Svelte 5** presentation layer:

```text
entrypoints/
  background.ts                     # MV3 service worker: lifecycle, storage/permission listeners, DNR sync
  options/                          # Options Page SPA (Svelte 5 + Tailwind CSS v4)
  popup/                            # Extension Popup SPA (Svelte 5 + Tailwind CSS v4)

src/
  domain/                           # Zero Svelte/Chrome/DOM imports
    models/
      types.ts                      # Core interfaces & CURRENT_SCHEMA_VERSION
      defaults.ts                   # Entity factories & UUID generation
    interfaces/
      index.ts                      # StorageRepository, PermissionChecker, DNR & validation contracts
    UrlValidator.ts                 # Origin, path prefix, query key & full config validation
    UrlMatcher.ts                   # Exact origin & segment-boundary path prefix matching
    UrlTransformer.ts               # Browser-independent URL & query transformation engine
    ConflictDetector.ts             # Self-redirect, cycle (Tarjan SCC), duplicate & chain detection
    Hierarchy.ts                    # Pure effective-activation & inheritance computations
    RuleCompiler.ts                 # Deterministic rule IDs & Chrome DNR rule compilation
    ConfigurationMigrator.ts        # Schema migrations & corrupted backup recovery
    utils.ts                        # Shared prototype-safe plain-object & canonical JSON helpers

  application/                      # Framework-independent use-case services
    ConfigurationService.ts         # Serialized CRUD, import/export, normalization & persistence coordination
    HierarchyService.ts             # Class facade delegating to domain Hierarchy helpers
    PermissionService.ts              # Origin match patterns & chrome.permissions integration
    RedirectService.ts              # Sync orchestration, read-only diagnostics & Test URL simulation

  infrastructure/
    storage/
      ChromeStorageRepository.ts    # chrome.storage.local adapter with write-dedup & backup
      ThemeStorage.ts               # Pure theme normalization and storage helpers
    chrome/
      DynamicRulesManager.ts        # Serialized, idempotent DNR synchronization

  stores/
    extensionState.svelte.ts        # Svelte 5 rune store ($state / $derived) bridging UI & services
    theme.svelte.ts                 # Svelte 5 Dark/Light theme store synced across views

  components/                       # Reusable Svelte 5 UI components
    ConfirmDialog.svelte
    GroupCategoryModal.svelte
    ImportExportModal.svelte
    PermissionsModal.svelte
    RepathoLogo.svelte
    SidebarTree.svelte
    SiteEditor.svelte
    TestUrlPanel.svelte

  utils/
    dialogA11y.ts                   # Accessible modal focus trap, topmost Escape & focus restoration

  assets/
    tailwind.css                    # Centralized Dark/Light theme design tokens & shared primitives

  shared/
    messages.ts                     # Typed runtime message contracts
```

## Architectural Boundaries

1. **Framework-Independent Core (`src/domain/`, `src/application/`, `src/infrastructure/`)**:
   - Imports zero Svelte or browser DOM APIs.
   - `src/domain/` imports zero Chrome APIs (`chrome.*`) and runs directly in Node/Vitest.
   - Dependency injection via interfaces (`StorageRepository`, `PermissionChecker`, `ChromeStorageAreaLike`, `DeclarativeNetRequestApiLike`, `ChromePermissionsApiLike`) enables full integration testing against deterministic mocks and real runtime execution against Chrome APIs.
2. **Svelte 5 Presentation Layer (`src/stores/`, `src/components/`, `entrypoints/options/`, `entrypoints/popup/`)**:
   - Consumes `createExtensionState()` and `createThemeState()` built with Svelte 5 runes (`$state`, `$derived`).
   - Reacts automatically to `chrome.storage.onChanged`, `chrome.permissions.onAdded`, and `chrome.permissions.onRemoved` so Popup and Options stay synchronized across open views.
3. **Background Service Worker (`entrypoints/background.ts`)**:
   - Synchronizes Chrome `declarativeNetRequest` rules on `onInstalled`, `onStartup`, configuration storage updates, permission grants/revocations, and validated internal runtime messages (`sender.id === chrome.runtime.id`).
   - Updates the action badge (`OFF` when paused, active rule count when enabled).
