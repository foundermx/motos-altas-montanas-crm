import { describe, expect, it } from "vitest";

import { groupSources, MAX_SLICES, OTHER_LABEL } from "../lib/group-sources";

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
