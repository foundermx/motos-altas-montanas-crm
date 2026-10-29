import { describe, expect, it } from "vitest";

import { productLinesIssues, totalUnits } from "../product-lines";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

describe("moto lines of a lead", () => {
  it("requires at least one moto", () => {
    expect(productLinesIssues([], "cash")).toHaveLength(1);
  });

  it("one moto, one unit is valid with any payment method", () => {
    const lines = [{ productId: A, quantity: 1 }];
    expect(productLinesIssues(lines, null)).toEqual([]);
    expect(productLinesIssues(lines, "financed")).toEqual([]);
    expect(productLinesIssues(lines, "cash")).toEqual([]);
  });

  it("several models or units only for cash", () => {
    const models = [
      { productId: A, quantity: 1 },
      { productId: B, quantity: 1 },
    ];
    const units = [{ productId: A, quantity: 3 }];
    for (const lines of [models, units]) {
      expect(productLinesIssues(lines, "cash")).toEqual([]);
      expect(productLinesIssues(lines, "financed")).toHaveLength(1);
      expect(productLinesIssues(lines, null)).toHaveLength(1);
    }
  });

  it("rejects the same moto twice", () => {
    const lines = [
      { productId: A, quantity: 1 },
      { productId: A, quantity: 2 },
    ];
    expect(productLinesIssues(lines, "cash")).toHaveLength(1);
  });

  it("sums the units", () => {
    expect(
      totalUnits([
        { productId: A, quantity: 2 },
        { productId: B, quantity: 5 },
      ]),
    ).toBe(7);
  });
});
