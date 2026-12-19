export type SourceSlice = {
  /** null groups every prospect without a lead source, and the "Otras" bucket. */
  sourceId: string | null;
  label: string;
  count: number;
};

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
