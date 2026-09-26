/**
 * Page buttons to render (1-based): every page when there are up to 7, otherwise the first,
 * the last and a window around `page`, with "…" gaps. Always 7 slots, so the control never
 * changes width while paging.
 */
export function pageWindow(page: number, totalPages: number): (number | "…")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  if (page <= 4) return [1, 2, 3, 4, 5, "…", totalPages];
  if (page >= totalPages - 3) {
    return [1, "…", ...Array.from({ length: 5 }, (_, i) => totalPages - 4 + i)];
  }
  return [1, "…", page - 1, page, page + 1, "…", totalPages];
}
