/** Helpers for reading URL search params in Server Components (Next 16: `searchParams` is a Promise). */

export type SearchParams = Record<string, string | string[] | undefined>;

export function getParam(params: SearchParams, key: string): string | undefined {
  const v = params[key];
  if (Array.isArray(v)) return v[0];
  return v;
}

export function getParamList(params: SearchParams, key: string): string[] {
  const v = params[key];
  if (v === undefined) return [];
  return Array.isArray(v) ? v : [v];
}

/** Builds a query string from an object, dropping empty values. */
export function buildQuery(values: Record<string, string | number | null | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(values)) {
    if (v === undefined || v === null || v === "") continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : "";
}
