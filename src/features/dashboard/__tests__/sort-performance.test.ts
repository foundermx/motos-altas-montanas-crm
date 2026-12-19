import { describe, expect, it } from "vitest";

import { sortPerformance } from "../lib/sort-performance";

const row = (name: string, overdue: number, onTimeRate: number | null) => ({
  userId: name,
  name,
  branchName: null,
  open: 0,
  overdue,
  onTimeRate,
  sales: 0,
  conversionRate: null,
});
const rows = [row("Bea", 1, 50), row("Ana", 1, null), row("Caro", 3, 80)];
const names = (r: { name: string }[]) => r.map((x) => x.name).join();

describe("sortPerformance()", () => {
  it("sorts both ways, ties by name", () => {
    expect(names(sortPerformance(rows, { key: "overdue", dir: "desc" }))).toBe("Caro,Ana,Bea");
    expect(names(sortPerformance(rows, { key: "overdue", dir: "asc" }))).toBe("Ana,Bea,Caro");
  });
  it("keeps sellers without data last in both directions", () => {
    expect(names(sortPerformance(rows, { key: "onTimeRate", dir: "desc" }))).toBe("Caro,Bea,Ana");
    expect(names(sortPerformance(rows, { key: "onTimeRate", dir: "asc" }))).toBe("Bea,Caro,Ana");
  });
});
