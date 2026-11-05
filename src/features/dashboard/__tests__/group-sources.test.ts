import { describe, expect, it } from "vitest";

import { groupSources, groupSourceSeries, MAX_SLICES, OTHER_LABEL } from "../lib/group-sources";

const slices = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    sourceId: `s${i}`,
    label: `Fuente ${i}`,
    count: n - i,
  }));

describe("groupSources()", () => {
  it("leaves the list untouched when the tail would be a single slice", () => {
    const input = slices(MAX_SLICES + 1);
    expect(groupSources(input)).toEqual(input);
  });

  it("folds the tail into a single 'Otras' slice", () => {
    const result = groupSources(slices(8));
    expect(result).toHaveLength(MAX_SLICES + 1);
    expect(result.at(-1)).toEqual({ sourceId: null, label: OTHER_LABEL, count: 3 + 2 + 1 });
  });

  it("preserves the grand total when grouping", () => {
    const input = slices(12);
    const total = input.reduce((sum, s) => sum + s.count, 0);
    expect(groupSources(input).reduce((sum, s) => sum + s.count, 0)).toBe(total);
  });

  it("handles an empty result set", () => {
    expect(groupSources([])).toEqual([]);
  });
});

describe("groupSourceSeries()", () => {
  const keys = ["2026-11-01", "2026-11-02"];
  const row = (sourceId: string | null, bucket: string, count: number) => ({
    sourceId,
    label: sourceId ?? "Sin fuente",
    bucket,
    count,
  });

  it("sums each source across buckets, biggest first, zero-filling the gaps", () => {
    const rows = [row("a", keys[0]!, 1), row("b", keys[0]!, 2), row("b", keys[1]!, 3)];
    expect(groupSourceSeries(rows, keys)).toEqual([
      {
        sourceId: "b",
        label: "b",
        count: 5,
        points: [
          { bucket: keys[0], count: 2 },
          { bucket: keys[1], count: 3 },
        ],
      },
      {
        sourceId: "a",
        label: "a",
        count: 1,
        points: [
          { bucket: keys[0], count: 1 },
          { bucket: keys[1], count: 0 },
        ],
      },
    ]);
  });

  it("folds the tail into 'Otras' per bucket, even when a kept source has no id", () => {
    const head = Array.from({ length: MAX_SLICES - 1 }, (_, i) => row(`s${i}`, keys[0]!, 10));
    const rows = [...head, row(null, keys[0]!, 9), row("t1", keys[0]!, 1), row("t2", keys[1]!, 2)];
    const series = groupSourceSeries(rows, keys);
    expect(series).toHaveLength(MAX_SLICES + 1);
    expect(series.find((s) => s.label === "Sin fuente")?.count).toBe(9);
    expect(series.at(-1)).toMatchObject({
      label: OTHER_LABEL,
      count: 3,
      points: [
        { bucket: keys[0], count: 1 },
        { bucket: keys[1], count: 2 },
      ],
    });
  });

  it("keeps the total of every bucket when grouping", () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(`s${i}`, keys[i % 2]!, i + 1));
    const perBucket = (bucket: string) =>
      groupSourceSeries(rows, keys).reduce(
        (sum, s) => sum + s.points.find((p) => p.bucket === bucket)!.count,
        0,
      );
    expect(perBucket(keys[0]!) + perBucket(keys[1]!)).toBe(45);
  });
});
