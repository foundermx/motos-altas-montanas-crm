import {
  addDays,
  addWeeks,
  differenceInCalendarDays,
  format,
  startOfDay,
  startOfWeek,
} from "date-fns";

import type { DateRange } from "@/lib/utils/date-range";
import { inZone } from "@/lib/utils/time-zone";

export type Bucket = "day" | "week";

/** Ranges up to 31 days are charted per day; longer ranges per week (Monday start). */
export function chooseBucket(range: DateRange): Bucket {
  const days = differenceInCalendarDays(range.to, range.from) + 1;
  return days <= 31 ? "day" : "week";
}

/** Key shared by SQL (`to_char(..., 'YYYY-MM-DD')`) and JS so buckets line up exactly. */
export function bucketKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Every bucket start inside the range, in order, so charts show zero-filled gaps. */
export function enumerateBuckets(range: DateRange, bucket: Bucket, tz?: string): string[] {
  const keys: string[] = [];
  const from = tz ? inZone(range.from, tz) : range.from;
  let cursor = bucket === "day" ? startOfDay(from) : startOfWeek(from, { weekStartsOn: 1 });
  const end = range.to;
  while (cursor <= end) {
    keys.push(bucketKey(cursor));
    cursor = bucket === "day" ? addDays(cursor, 1) : addWeeks(cursor, 1);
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
