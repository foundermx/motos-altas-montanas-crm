import { describe, expect, it } from "vitest";

import {
  createProductSchema,
  productFiltersSchema,
  productFormSchema,
  productMaxYear,
  productPriceSchema,
  productYearSchema,
} from "../product-schema";

describe("productPriceSchema", () => {
  it("normalizes to a 2-decimal numeric string", () => {
    expect(productPriceSchema.parse("45000")).toBe("45000.00");
    expect(productPriceSchema.parse("45000.5")).toBe("45000.50");
    expect(productPriceSchema.parse("1234,99")).toBe("1234.99");
    expect(productPriceSchema.parse(" $ 99 ")).toBe("99.00");
    expect(productPriceSchema.parse(0)).toBe("0.00");
  });

  it("maps empty to null", () => {
    expect(productPriceSchema.parse("")).toBeNull();
    expect(productPriceSchema.parse("   ")).toBeNull();
    expect(productPriceSchema.parse(null)).toBeNull();
    expect(productPriceSchema.parse(undefined)).toBeNull();
  });

  it("rejects negatives, letters and more than 2 decimals", () => {
    expect(productPriceSchema.safeParse("-1").success).toBe(false);
    expect(productPriceSchema.safeParse("abc").success).toBe(false);
    expect(productPriceSchema.safeParse("10.123").success).toBe(false);
    expect(productPriceSchema.safeParse("1e5").success).toBe(false);
  });
});

describe("productYearSchema", () => {
  it("accepts the valid range and coerces strings", () => {
    expect(productYearSchema.parse("2024")).toBe(2024);
    expect(productYearSchema.parse(1990)).toBe(1990);
    expect(productYearSchema.parse(String(productMaxYear()))).toBe(productMaxYear());
  });

  it("maps empty to null", () => {
    expect(productYearSchema.parse("")).toBeNull();
    expect(productYearSchema.parse(undefined)).toBeNull();
    expect(productYearSchema.parse(null)).toBeNull();
  });

  it("rejects out-of-range and non-integer years", () => {
    expect(productYearSchema.safeParse("1989").success).toBe(false);
    expect(productYearSchema.safeParse(productMaxYear() + 1).success).toBe(false);
    expect(productYearSchema.safeParse("2020.5").success).toBe(false);
    expect(productYearSchema.safeParse("año").success).toBe(false);
  });
});

describe("createProductSchema", () => {
  it("requires a name and normalizes optional fields", () => {
    const parsed = createProductSchema.parse({
      name: "  Italika FT150  ",
      brand: "",
      model: " FT150 ",
      year: "2025",
      price: "32500",
      description: "",
    });
    expect(parsed).toEqual({
      name: "Italika FT150",
      brand: null,
      model: "FT150",
      year: 2025,
      price: "32500.00",
      description: null,
    });
  });

  it("fails without a name", () => {
    const result = createProductSchema.safeParse({ name: " " });
    expect(result.success).toBe(false);
  });
});

describe("productFiltersSchema", () => {
  it("parses URL params with defaults", () => {
    expect(productFiltersSchema.parse({})).toEqual({
      page: 1,
      pageSize: 25,
      q: "",
      includeInactive: false,
    });
    expect(productFiltersSchema.parse({ page: "3", q: " ft ", includeInactive: "1" })).toEqual({
      page: 3,
      pageSize: 25,
      q: "ft",
      includeInactive: true,
    });
  });
});

describe("productFormSchema (client)", () => {
  it("accepts string-only values and flags bad price/year formats", () => {
    expect(productFormSchema.safeParse({ name: "X", year: "2024", price: "10.50" }).success).toBe(
      true,
    );
    expect(productFormSchema.safeParse({ name: "X", year: "24" }).success).toBe(false);
    expect(productFormSchema.safeParse({ name: "X", price: "-5" }).success).toBe(false);
  });
});
