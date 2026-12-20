export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function toReadonlySet(values: Iterable<string>): ReadonlySet<string> {
  return new Set(values);
}

function normalizeForCanonicalJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeForCanonicalJson);
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const prop = value[key];
      if (prop !== undefined) {
        out[key] = normalizeForCanonicalJson(prop);
      }
    }
    return out;
  }
  return value;
}

/**
 * Deterministic key-order-independent JSON serialization for structural comparisons.
 */
export function canonicalJsonStringify(value: unknown): string {
  return JSON.stringify(normalizeForCanonicalJson(value));
}
