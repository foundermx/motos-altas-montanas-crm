import type { SellerPerformanceRow } from "../queries/get-team-performance";

export type PerformanceSort = {
  key: "open" | "overdue" | "onTimeRate" | "sales" | "conversionRate";
  dir: "asc" | "desc";
};

/** Sorted copy; "—" (no data for that rate) always goes last, ties by name. */
export function sortPerformance(
  rows: readonly SellerPerformanceRow[],
  { key, dir }: PerformanceSort,
): SellerPerformanceRow[] {
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    const byName = a.name.localeCompare(b.name, "es");
    if (x === null || y === null) return x === y ? byName : x === null ? 1 : -1;
    return (dir === "desc" ? y - x : x - y) || byName;
  });
}
