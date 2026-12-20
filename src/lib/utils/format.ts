import { TZDate } from "@date-fns/tz";
import {
  format,
  formatDistanceToNowStrict,
  isThisYear,
  isToday,
  isTomorrow,
  isYesterday,
} from "date-fns";
import { es } from "date-fns/locale";

const DEFAULT_LOCALE = "es-MX";

/**
 * Display time zone for formatted dates. Read from a public env var so server rendering
 * (UTC on Vercel — `TZ` is reserved there) and the browser format identically, in the
 * business's zone. Business *calculations* use the tenant zone (see lib/utils/time-zone.ts).
 */
export const DISPLAY_TIME_ZONE = process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE || "UTC";

function zoned(date: Date | string): TZDate {
  return new TZDate(typeof date === "string" ? new Date(date) : date, DISPLAY_TIME_ZONE);
}

export function formatCurrency(
  value: number | string | null | undefined,
  currency = "MXN",
): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "string" ? Number(value) : value;
  if (Number.isNaN(n)) return "—";
  return new Intl.NumberFormat(DEFAULT_LOCALE, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat(DEFAULT_LOCALE).format(value);
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value.toFixed(digits)}%`;
}

export function formatDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(zoned(date), "d MMM yyyy", { locale: es });
}

/** "sábado 19 de diciembre" */
export function formatWeekday(date: Date): string {
  return format(zoned(date), "EEEE d 'de' MMMM", { locale: es });
}

const CALENDAR_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a calendar date with no time ("2027-03-15", a `date` column or input). */
export function isCalendarDate(value: string): boolean {
  const m = CALENDAR_DATE_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d;
}

/**
 * "2027-03-15" → "15 mar 2027". A calendar date has no time zone: it is formatted as written,
 * never shifted to the previous day by reading it as UTC midnight. Anything else is returned as is.
 */
export function formatCalendarDate(value: string | null | undefined): string {
  if (!value) return "—";
  if (!isCalendarDate(value)) return value;
  const [y, m, d] = value.split("-").map(Number) as [number, number, number];
  return format(new Date(y, m - 1, d), "d MMM yyyy", { locale: es });
}

export function formatDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(zoned(date), "d MMM yyyy, HH:mm", { locale: es });
}

/** "hoy" / "mañana" / "ayer" / "17 dic": the day next to an hour. */
export function formatDay(date: Date | string): string {
  const d = zoned(date);
  if (isToday(d)) return "hoy";
  if (isTomorrow(d)) return "mañana";
  if (isYesterday(d)) return "ayer";
  return format(d, isThisYear(d) ? "d MMM" : "d MMM yyyy", { locale: es });
}

/** "14 – 20 dic", "28 dic – 3 ene": both ends included. */
export function formatDayRange(from: Date, to: Date): string {
  const [a, b] = [zoned(from), zoned(to)];
  const start = format(a, a.getMonth() === b.getMonth() ? "d" : "d MMM", { locale: es });
  return `${start} – ${format(b, "d MMM", { locale: es })}`;
}

/** "17 dic, 19:27"; the year only when it isn't the current one. For recent events in a line. */
export function formatDayTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = zoned(date);
  return format(d, isThisYear(d) ? "d MMM, HH:mm" : "d MMM yyyy, HH:mm", { locale: es });
}

export function formatTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return format(zoned(date), "HH:mm", { locale: es });
}

/** "hoy 14:30" / "ayer" / "hace 3 días" style label for timelines. */
export function formatRelative(date: Date | string | null | undefined): string {
  if (!date) return "—";
  const d = zoned(date);
  if (isToday(d)) return `hoy ${format(d, "HH:mm")}`;
  if (isYesterday(d)) return `ayer ${format(d, "HH:mm")}`;
  return formatDistanceToNowStrict(d, { addSuffix: true, locale: es });
}

export function fullName(first: string, last?: string | null): string {
  return [first, last].filter(Boolean).join(" ").trim();
}

const graphemes = new Intl.Segmenter("es", { granularity: "grapheme" });

/**
 * First letter (or digit) of the first two words, taken by grapheme so an emoji is never cut in
 * half; words that start with an emoji or a symbol are skipped ("Prueba 🏍️ Lupita" → "PL").
 */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => {
      for (const { segment } of graphemes.segment(word)) {
        if (/^[\p{L}\p{N}]/u.test(segment)) return segment.toLocaleUpperCase("es");
      }
      return "";
    })
    .filter(Boolean)
    .slice(0, 2)
    .join("");
}
