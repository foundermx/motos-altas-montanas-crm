import {
  addDays,
  addMonths,
  addWeeks,
  differenceInCalendarDays,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import type { DateRange } from "@/lib/utils/date-range";
import { inZone } from "@/lib/utils/time-zone";

export type Bucket = "day" | "week" | "month";

/** Up to 31 days per day, up to ~4 months per week (Monday start), longer ranges per month. */
export function chooseBucket(range: DateRange): Bucket {
  const days = differenceInCalendarDays(range.to, range.from) + 1;
  if (days <= 31) return "day";
  return days <= 120 ? "week" : "month";
}

function bucketStart(date: Date, bucket: Bucket): Date {
  if (bucket === "day") return startOfDay(date);
  if (bucket === "week") return startOfWeek(date, { weekStartsOn: 1 });
  return startOfMonth(date);
}

function nextBucket(date: Date, bucket: Bucket): Date {
  if (bucket === "day") return addDays(date, 1);
  if (bucket === "week") return addWeeks(date, 1);
  return addMonths(date, 1);
}

/** Key shared by SQL (`to_char(..., 'YYYY-MM-DD')`) and JS so buckets line up exactly. */
export function bucketKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Every bucket start inside the range, in order, so charts show zero-filled gaps. */
export function enumerateBuckets(range: DateRange, bucket: Bucket, tz?: string): string[] {
  const keys: string[] = [];
  const from = tz ? inZone(range.from, tz) : range.from;
  let cursor = bucketStart(from, bucket);
  const end = range.to;
  while (cursor <= end) {
    keys.push(bucketKey(cursor));
    cursor = nextBucket(cursor, bucket);
  }
  return keys;
}

/** Merges sparse `{ bucket, count }` rows over the full bucket list (missing ⇒ 0). */
export function fillBuckets(
  keys: readonly string[],
  rows: readonly { bucket: string; count: number }[],
): { bucket: string; count: number }[] {
  const map = new Map(rows.map((r) => [r.bucket, r.count]));
  return keys.map((bucket) => ({ bucket, count: map.get(bucket) ?? 0 }));
}
