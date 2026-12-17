import { describe, expect, it } from "vitest";

import { bucketKey, chooseBucket, enumerateBuckets, fillBuckets } from "../lib/buckets";
import { conversionCaption, conversionRate } from "../lib/metrics";

const range = (from: Date, to: Date) => ({ from, to });

describe("chooseBucket()", () => {
  it("uses days for ranges of up to 31 days", () => {
    expect(chooseBucket(range(new Date(2026, 8, 15), new Date(2026, 8, 15)))).toBe("day");
    expect(chooseBucket(range(new Date(2026, 8, 1), new Date(2026, 8, 30)))).toBe("day");
    expect(chooseBucket(range(new Date(2026, 9, 1), new Date(2026, 9, 31)))).toBe("day");
  });
  it("uses weeks beyond 31 days", () => {
    expect(chooseBucket(range(new Date(2026, 8, 1), new Date(2026, 9, 2)))).toBe("week");
    expect(chooseBucket(range(new Date(2026, 6, 1), new Date(2026, 9, 15)))).toBe("week");
    expect(chooseBucket(range(new Date(2026, 0, 1), new Date(2026, 11, 31)))).toBe("month");
  });
});

describe("enumerateBuckets()", () => {
  it("lists every day of the range", () => {
    const keys = enumerateBuckets(
      range(new Date(2026, 8, 28), new Date(2026, 9, 2, 23, 59)),
      "day",
    );
    expect(keys).toEqual(["2026-09-28", "2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02"]);
  });
  it("lists Monday-based weeks covering the range", () => {
    // 1 sep 2026 is a Tuesday → first week starts Monday 31 aug.
    const keys = enumerateBuckets(
      range(new Date(2026, 8, 1), new Date(2026, 8, 30, 23, 59)),
      "week",
    );
    expect(keys).toEqual(["2026-08-31", "2026-09-07", "2026-09-14", "2026-09-21", "2026-09-28"]);
  });
});

describe("fillBuckets()", () => {
  it("zero-fills missing buckets and keeps order", () => {
    const keys = ["2026-09-01", "2026-09-02", "2026-09-03"];
    expect(fillBuckets(keys, [{ bucket: "2026-09-03", count: 4 }])).toEqual([
      { bucket: "2026-09-01", count: 0 },
      { bucket: "2026-09-02", count: 0 },
      { bucket: "2026-09-03", count: 4 },
    ]);
  });
  it("bucketKey matches the SQL to_char format", () => {
    expect(bucketKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });
});

describe("conversionRate()", () => {
  it("is null when nothing was created in the period", () => {
    expect(conversionRate(0, 0)).toBeNull();
    expect(conversionRate(3, 0)).toBeNull();
  });
  it("returns a percentage with one decimal", () => {
    expect(conversionRate(1, 3)).toBe(33.3);
    expect(conversionRate(2, 8)).toBe(25);
    expect(conversionRate(0, 10)).toBe(0);
  });
});

describe("conversionCaption()", () => {
  it("says how many of the period's prospects are already a sale", () => {
    expect(conversionCaption(1, 4)).toBe("1 de 4 prospectos del periodo ya es venta");
    expect(conversionCaption(2, 4)).toBe("2 de 4 prospectos del periodo ya son venta");
    expect(conversionCaption(1, 1)).toBe("1 de 1 prospecto del periodo ya es venta");
    expect(conversionCaption(0, 0)).toBe("Sin prospectos creados en el periodo");
  });
});
