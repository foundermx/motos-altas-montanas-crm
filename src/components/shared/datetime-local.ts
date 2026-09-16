import { format, isValid } from "date-fns";

/**
 * Helpers for `<input type="datetime-local">`, which speaks local wall-clock time without a
 * zone. Forms keep the raw input string and convert to an ISO instant right before calling the
 * server action, so the server always receives an unambiguous timestamp.
 */

/** Date → "yyyy-MM-ddTHH:mm" in the browser's local time (rounded down to the minute). */
export function toDateTimeLocalValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (!isValid(d)) return "";
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

/** "yyyy-MM-ddTHH:mm" (local) → Date, or null when empty/invalid. */
export function parseDateTimeLocalValue(value: string | null | undefined): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isValid(d) ? d : null;
}

/** "yyyy-MM-ddTHH:mm" (local) → ISO instant string for the server, or "" when invalid. */
export function dateTimeLocalToIso(value: string | null | undefined): string {
  const d = parseDateTimeLocalValue(value);
  return d ? d.toISOString() : "";
}
