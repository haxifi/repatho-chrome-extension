# Domain Model

All domain entities and contracts are defined in [`src/domain/models/types.ts`](../src/domain/models/types.ts), [`src/domain/models/defaults.ts`](../src/domain/models/defaults.ts), and [`src/domain/interfaces/index.ts`](../src/domain/interfaces/index.ts).

## Entity Hierarchy

```text
RedirectConfiguration (schemaVersion, settings, groups[])
  └── RedirectGroup (id, name, description?, enabled, sortOrder, categories[])
        └── RedirectCategory (id, name, enabled, sortOrder, sites[])
              └── RedirectSite (id, name, enabled, sortOrder, sourceBaseUrl, targetBaseUrl, matchPathPrefix?, queryMappings[], queryRemovals[])
                    └── QueryParameterMapping (id, key, value)
```

## Entity Specifications

| Entity | Fields | Rules & Invariants |
|---|---|---|
| `RedirectConfiguration` | `schemaVersion`, `groups`, `settings` | `schemaVersion` must be a positive integer (`1`); all entity IDs must be globally unique across the configuration |
| `ExtensionSettings` | `enabled`, `showNotifications` | Booleans controlling global rule activation and in-app status notices |
| `RedirectGroup` | `id`, `name`, `description?`, `enabled`, `sortOrder`, `categories` | Non-empty `id` and trimmed `name`; finite `sortOrder` |
| `RedirectCategory` | `id`, `name`, `enabled`, `sortOrder`, `sites` | Non-empty `id` and trimmed `name`; finite `sortOrder` |
| `RedirectSite` | `id`, `name`, `enabled`, `sortOrder`, `sourceBaseUrl`, `targetBaseUrl`, `matchPathPrefix?`, `queryMappings`, `queryRemovals` | Valid HTTP/HTTPS origin-only URLs; `sourceBaseUrl !== targetBaseUrl` after normalization; optional ASCII forward-slash segment-boundary prefix |
| `QueryParameterMapping` | `id`, `key`, `value` | Unique `id`; unique trimmed non-empty `key` (no control characters, whitespace, `=`, `&`, `#`, `?`); cannot overlap `queryRemovals` |

## Identity & Stability

- Every entity receives a UUID generated via `generateId()` (`crypto.randomUUID()` with `crypto.getRandomValues` fallback).
- Array indices are **never** used as identifiers.
- Deterministic Chrome DNR rule IDs are derived from `RedirectSite.id` via FNV-1a hashing in `RuleCompiler` and are never persisted inside the domain model.

## Hierarchical Activation (`Hierarchy` / `HierarchyService`)

Defined in pure domain module [`src/domain/Hierarchy.ts`](../src/domain/Hierarchy.ts) and re-exposed via the thin facade [`src/application/HierarchyService.ts`](../src/application/HierarchyService.ts):

```ts
effectiveEnabled =
  config.settings.enabled &&
  group.enabled &&
  category.enabled &&
  site.enabled
```

Disabling a Group, Category, or global switch **never mutates** child `enabled` booleans. Re-enabling a parent immediately restores each child's individually configured state.
