# URL Transformation Engine

Implemented in [`src/domain/UrlValidator.ts`](../src/domain/UrlValidator.ts), [`src/domain/UrlMatcher.ts`](../src/domain/UrlMatcher.ts), [`src/domain/UrlTransformer.ts`](../src/domain/UrlTransformer.ts), and [`src/domain/ConflictDetector.ts`](../src/domain/ConflictDetector.ts) with zero browser or Chrome API dependencies.

## 1. Base URL Normalization & Validation

`parseBaseUrl()` enforces origin-only HTTP/HTTPS URLs:

- Rejects empty strings, whitespace, `?`, `#`, embedded credentials (`user:pass@`), port `0`, non-HTTP(S) schemes (`ftp:`, `javascript:`, `chrome:`, `chrome-extension:`, `file:`, `data:`), and non-root paths (`/app`).
- Normalizes default ports (`http://example.com:80` → `http://example.com`, `https://example.com:443` → `https://example.com`).
- Allows `localhost`, loopback IPs (`127.0.0.1`, `[::1]`), private LAN hosts (`192.168.x.x`), and single-label dev hosts.
- Rejects self-referencing redirects (`source.origin === target.origin`).

## 2. Exact Origin & Segment-Boundary Matching

`matchesSiteUrl()` compares:

1. `parsedCandidate.protocol` (`http:` or `https:`)
2. `parsedCandidate.origin === source.origin` (exact protocol + hostname + effective port — never matches subdomains implicitly and never uses substring matching)
3. `matchesPathPrefix(parsedCandidate.pathname, site.matchPathPrefix)`:
   - Empty/`/` matches any path starting with `/`.
   - `/app` matches `/app`, `/app/`, and `/app/login`, and **rejects** `/application/login`.
   - Path prefixes reject non-ASCII/control characters, whitespace, `?`, `#`, empty segments (`//`), dot segments (`.` / `..`), and backslashes (`\`).

## 3. Path, Query & Hash Transformation

`transformUrl()` builds the output via `new URL(targetOrigin)` and copies `pathname`, transformed search parameters, and `hash` without string concatenation (preventing protocol-relative `//host` injection).

- **Path**: Always preserved verbatim.
- **Hash**: Always preserved verbatim (`#section-2`).
- **No Query Rules Configured**: Preserves `parsedInput.search` verbatim.
- **Query Removals (`queryRemovals`)**: Deletes all occurrences of listed parameter keys.
- **Selective Query Replacement (`queryMappings`)**:
  - Replaces matching keys with static configured values **only if the key already exists** (`replaceOnly: true` semantics).
  - Never injects missing configured parameters.
  - Preserves unrelated dynamic query parameters (including authentication tickets) and unrelated duplicate parameters in their original order.
  - **Raw Encoding & Malformed Percent-Encoding Resilience**: `transformRawSearch()` preserves untouched `%20` vs `+` encodings and valueless flags (`?flag`), replaces mapped valueless flags cleanly, supports empty replacement values, and handles malformed percent sequences without throwing.
  - **Duplicate Mapped Key Behavior (Verified against Chromium)**: When a mapped key appears multiple times in the source URL (e.g., `?environment=dev&environment=prod`), Chrome `declarativeNetRequest` `addOrReplaceParams` with `replaceOnly: true` replaces **only the first occurrence** (`?environment=local&environment=prod`) and preserves subsequent occurrences. `transformRawSearch()` (and `transformSearchParams()`) implement this exact deterministic rule so the Test URL Simulator matches live Chrome redirects verbatim.

## 4. Redirect Loop & Conflict Detection

`detectConflicts()` analyzes active sites before compilation:

- **`SELF_REDIRECT`**: Blocks sites where `sourceOrigin === targetOrigin`.
- **`DUPLICATE_SOURCE`**: Blocks duplicate active rules sharing the exact same `sourceOrigin` and normalized `matchPathPrefix`.
- **`REDIRECT_LOOP`**: Builds a directed origin+overlapping-prefix graph (`A.targetOrigin === B.sourceOrigin` with overlapping path prefixes) and runs Tarjan's Strongly Connected Components (SCC) algorithm. Every site participating in any cycle (`A → B → A`, `A → B → C → A`, etc.) is blocked from Chrome DNR rule registration.
- **`CHAIN_WARNING`**: Reports non-cyclic chains (`A → B` where `B` does not cycle back to `A`) as UI warnings without blocking execution.
