/** Rows beyond this are dropped from an export (one capped page instead of streaming). */
export const CSV_EXPORT_LIMIT = 5000;

/** Escapes a CSV field (RFC 4180) and neutralizes spreadsheet formula injection. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Joins rows into a CSV document with a BOM so Excel reads UTF-8 accents correctly. */
export function toCsv(rows: readonly (readonly string[])[]): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
