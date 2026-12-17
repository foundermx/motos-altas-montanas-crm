import { TZDate } from "@date-fns/tz";
import { format, isValid } from "date-fns";

import { DISPLAY_TIME_ZONE } from "@/lib/utils/format";

/**
 * Helpers for `<input type="datetime-local">`, which speaks wall-clock time without a zone. The
 * wall clock is the business's (`DISPLAY_TIME_ZONE`, the zone every date is shown in), never the
 * browser's: a browser set to UTC would otherwise move "tomorrow" past midnight in Mexico City.
 * Forms keep the raw input string and convert to an ISO instant right before calling the server
 * action, so the server always receives an unambiguous timestamp.
 */

/** Date → "yyyy-MM-ddTHH:mm" in the business zone (rounded down to the minute). */
export function toDateTimeLocalValue(
  date: Date | string | null | undefined,
  timeZone = DISPLAY_TIME_ZONE,
): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (!isValid(d)) return "";
  return format(new TZDate(d, timeZone), "yyyy-MM-dd'T'HH:mm");
}

const LOCAL_VALUE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

/** "yyyy-MM-ddTHH:mm" (business zone) → Date, or null when empty/invalid. */
export function parseDateTimeLocalValue(
  value: string | null | undefined,
  timeZone = DISPLAY_TIME_ZONE,
): Date | null {
  const m = value ? LOCAL_VALUE.exec(value) : null;
  if (!m) return null;
  const [y, mo, d, h, mi, s = 0] = m.slice(1).map((v) => Number(v ?? 0)) as number[];
  const zoned = new TZDate(y!, mo! - 1, d!, h!, mi!, s, timeZone);
  // Reject overflow ("2026-13-40") instead of letting Date roll it into another day.
  if (!isValid(zoned) || zoned.getMonth() !== mo! - 1 || zoned.getDate() !== d!) return null;
  return new Date(zoned.getTime());
}

/** "yyyy-MM-ddTHH:mm" (business zone) → ISO instant string for the server, or "" when invalid. */
export function dateTimeLocalToIso(
  value: string | null | undefined,
  timeZone = DISPLAY_TIME_ZONE,
): string {
  const d = parseDateTimeLocalValue(value, timeZone);
  return d ? d.toISOString() : "";
}
