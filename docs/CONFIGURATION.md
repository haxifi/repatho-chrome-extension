# Configuration & Storage

Implemented in [`src/infrastructure/storage/ChromeStorageRepository.ts`](../src/infrastructure/storage/ChromeStorageRepository.ts), [`src/domain/ConfigurationMigrator.ts`](../src/domain/ConfigurationMigrator.ts), and [`src/application/ConfigurationService.ts`](../src/application/ConfigurationService.ts).

## 1. `chrome.storage.local` Keys

| Storage Key | Purpose |
|---|---|
| `urm_config` | Persisted `RedirectConfiguration` (`schemaVersion: 1`) |
| `urm_managed_rule_ids` | Array of DNR rule IDs managed by Repatho |
| `urm_corrupted_backup` | Recovery object `{ savedAt, data }` written only when stored config fails validation |
| `urm_theme` | Persisted UI theme preference (`'dark'` default or `'light'`) |

## 2. Write Deduplication & Corrupted Recovery

- **Write Avoidance**: `ChromeStorageRepository.save()` validates with `assertValidConfiguration()` and skips `chrome.storage.local.set()` if serialized JSON matches either the last saved snapshot or the current stored entry.
- **Safe Recovery**: If `urm_config` fails schema or domain validation, `load()` preserves the raw payload under `urm_corrupted_backup` without overwriting `urm_config`, returns a safe empty default for runtime operation, and surfaces a **Download Backup / Dismiss** recovery banner in Options (plus diagnostic alert in Popup).

## 3. Schema Versioning & Migrations

- `CURRENT_SCHEMA_VERSION = 1`.
- Legacy unversioned objects (`schemaVersion === undefined`) are normalized via `sanitizeImportedOrLegacyV0()` (stripping transient `ruleId`/`activeRuleId` properties and filling missing defaults).
- Sequential version migrations (`1 → 2 → 3`) execute via `runMigrationSteps(data, fromVersion, targetVersion, registry)`.
- Future schema versions (`schemaVersion > CURRENT_SCHEMA_VERSION`) are rejected cleanly with a recovery backup.

## 4. JSON Export & Import Format

Example exported configuration:

```json
{
  "schemaVersion": 1,
  "settings": {
    "enabled": true,
    "showNotifications": true
  },
  "groups": [
    {
      "id": "b29a6f14-92cb-4e27-9d1a-f984cb5f204e",
      "name": "Enterprise",
      "enabled": true,
      "sortOrder": 0,
      "categories": [
        {
          "id": "6c7e2f4b-57c8-4012-9072-76210772e2de",
          "name": "DEV",
          "enabled": true,
          "sortOrder": 0,
          "sites": [
            {
              "id": "c77a51a6-f5ef-4e0e-880e-7cf8a258df92",
              "name": "Portal DEV",
              "enabled": true,
              "sortOrder": 0,
              "sourceBaseUrl": "https://portal-dev.example.com",
              "targetBaseUrl": "http://localhost:8081",
              "matchPathPrefix": "/app",
              "queryMappings": [
                {
                  "id": "f4c13a10-2177-4091-a25e-84323b9d7812",
                  "key": "environment",
                  "value": "local"
                }
              ],
              "queryRemovals": ["utm_source"]
            }
          ]
        }
      ]
    }
  ]
}
```

Import validation (`ConfigurationService.parseAndValidateImport`) enforces valid JSON, schema validation, unique entity IDs across all levels, site URL/query validation, and explicit user confirmation (`confirmOverwrite`) before overwriting `urm_config`. Active Chrome DNR rule IDs are never exported and are always regenerated from `site.id`.
