export type SourceSlice = {
  /** null groups every prospect without a lead source, and the "Otras" bucket. */
  sourceId: string | null;
  label: string;
  count: number;
};

export type SourceSeries = SourceSlice & { points: { bucket: string; count: number }[] };

/** More than ~6 rows stop being readable; the tail is grouped into "Otras". */
export const MAX_SLICES = 5;
export const OTHER_LABEL = "Otras";
export const UNKNOWN_LABEL = "Sin fuente";

/**
 * Keeps the biggest sources and folds the rest into a single "Otras" slice. Rows must already
 * be sorted by count desc. Returns as-is when the tail would be a single slice (nothing gained
 * by relabelling one source "Otras").
 */
export function groupSources(slices: SourceSlice[]): SourceSlice[] {
  if (slices.length <= MAX_SLICES + 1) return slices;
  const head = slices.slice(0, MAX_SLICES);
  const tail = slices.slice(MAX_SLICES);
  return [
    ...head,
    { sourceId: null, label: OTHER_LABEL, count: tail.reduce((sum, s) => sum + s.count, 0) },
  ];
}

/**
 * `groupSources` over rows counted per bucket: same grouping, and each resulting source keeps its
 * zero-filled counts for every key. Rows may come in any order.
 */
export function groupSourceSeries(
  rows: readonly (SourceSlice & { bucket: string })[],
  keys: readonly string[],
): SourceSeries[] {
  const totals = new Map<string | null, SourceSlice>();
  for (const { sourceId, label, count } of rows) {
    const slice = totals.get(sourceId);
    if (slice) slice.count += count;
    else totals.set(sourceId, { sourceId, label, count });
  }
  const sorted = [...totals.values()].sort((a, b) => b.count - a.count);
  const grouped = groupSources(sorted);
  const folded = grouped.length < sorted.length;
  const kept = new Set(sorted.slice(0, MAX_SLICES).map((s) => s.sourceId));

  return grouped.map((slice, i) => {
    const isOther = folded && i === grouped.length - 1;
    const counts = new Map<string, number>();
    for (const r of rows) {
      if (isOther ? kept.has(r.sourceId) : r.sourceId !== slice.sourceId) continue;
      counts.set(r.bucket, (counts.get(r.bucket) ?? 0) + r.count);
    }
    return { ...slice, points: keys.map((bucket) => ({ bucket, count: counts.get(bucket) ?? 0 })) };
  });
}
