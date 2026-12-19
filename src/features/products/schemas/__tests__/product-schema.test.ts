import { describe, expect, it } from "vitest";

import {
  createProductSchema,
  MAX_PHOTO_BYTES,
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
    expect(productPriceSchema.safeParse(0).success).toBe(false);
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
  it("normalizes optional fields", () => {
    const parsed = createProductSchema.parse({
      name: "  Italika FT150  ",
      type: "motorcycle",
      brand: " Italika ",
      model: " FT150 ",
      year: "2025",
      price: "32500",
      description: "",
    });
    expect(parsed).toEqual({
      name: "Italika FT150",
      type: "motorcycle",
      brand: "Italika",
      model: "FT150",
      year: 2025,
      price: "32500.00",
      description: null,
    });
  });

  const ok = { name: "FT150", type: "work", brand: "Italika", year: "", price: "100" };
  it.each(["name", "type", "brand", "price"])("requires %s", (field) => {
    expect(createProductSchema.safeParse(ok).success).toBe(true);
    expect(createProductSchema.safeParse({ ...ok, [field]: "" }).success).toBe(false);
  });

  it("takes only a real, small JPEG as photo", () => {
    const url = (bytes: number[], type = "jpeg") =>
      `data:image/${type};base64,${Buffer.from(bytes).toString("base64")}`;
    const photo = (value: unknown) => createProductSchema.safeParse({ ...ok, photo: value });
    expect(photo(url([0xff, 0xd8, 0xff, 0xe0])).data?.photo).toBeInstanceOf(Buffer);
    expect(photo(null).data?.photo).toBeNull();
    expect(photo(undefined).data?.photo).toBeUndefined();
    // An SVG or HTML renamed to JPEG would run scripts when opened: refused by its bytes.
    expect(photo(url([...Buffer.from("<svg onload=alert(1)>")])).success).toBe(false);
    expect(photo(url([0xff, 0xd8, 0xff], "svg+xml")).success).toBe(false);
    expect(photo(url([0xff, 0xd8, 0xff, ...Array(MAX_PHOTO_BYTES).fill(0)])).success).toBe(false);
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
  it("explains the same rules before sending", () => {
    const ok = { name: "X", type: "scooter", brand: "Vento", year: "2024", price: "10.50" };
    expect(productFormSchema.safeParse(ok).success).toBe(true);
    for (const bad of [
      { year: "24" },
      { year: "1980" },
      { price: "-5" },
      { price: "0" },
      { brand: "" },
    ]) {
      expect(productFormSchema.safeParse({ ...ok, ...bad }).success).toBe(false);
    }
  });
});
