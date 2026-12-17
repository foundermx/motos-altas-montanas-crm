import type { AuditChanges, AuditedField } from "./record-activity";

function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined) return null;
  return value;
}

/**
 * Computes `{ field: { from, to } }` for the given fields, skipping unchanged ones.
 * Pass the list of fields explicitly so sensitive columns are never logged by accident.
 */
export function diffChanges<T extends Record<string, unknown>>(
  before: T | null | undefined,
  after: Partial<T>,
  fields: readonly (keyof T & AuditedField)[],
): AuditChanges {
  const changes: AuditChanges = {};
  for (const field of fields) {
    if (!(field in after)) continue;
    const from = normalize(before?.[field]);
    const to = normalize(after[field]);
    if (JSON.stringify(from) !== JSON.stringify(to)) {
      changes[field] = { from, to };
    }
  }
  return changes;
}
