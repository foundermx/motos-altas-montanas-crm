import { describe, expect, it } from "vitest";

import { assertPurchaseDateInRange, purchaseDateIssue } from "../purchase-date";

const ZONE = "America/Mexico_City";
// 2 am UTC del 5 de noviembre: en CDMX todavía es 4 de noviembre.
const NOW = new Date("2026-11-05T02:00:00.000Z");

describe("assertPurchaseDateInRange()", () => {
  it("accepts today (tenant zone), the future and no date", () => {
    expect(() => assertPurchaseDateInRange("2026-11-04", null, ZONE, NOW)).not.toThrow();
    expect(() => assertPurchaseDateInRange("2027-06-15", null, ZONE, NOW)).not.toThrow();
    expect(() => assertPurchaseDateInRange(null, "2020-01-01", ZONE, NOW)).not.toThrow();
  });

  it("rejects a past date", () => {
    expect(() => assertPurchaseDateInRange("2026-11-03", null, ZONE, NOW)).toThrow(/ya pasó/);
    expect(() => assertPurchaseDateInRange("2000-01-01", "2030-01-15", ZONE, NOW)).toThrow();
  });

  it("lets an unchanged old date stay", () => {
    expect(() => assertPurchaseDateInRange("2026-01-01", "2026-01-01", ZONE, NOW)).not.toThrow();
  });
});

describe("assertPurchaseDateInRange() upper bound (39)", () => {
  it("accepts up to 12 months from today and names the maximum beyond it", () => {
    expect(() => assertPurchaseDateInRange("2027-11-04", null, ZONE, NOW)).not.toThrow();
    expect(() => assertPurchaseDateInRange("2027-11-05", null, ZONE, NOW)).toThrow(
      "La fecha estimada de compra debe ser entre hoy y el 4 nov 2027 (máximo 12 meses)",
    );
    expect(() => assertPurchaseDateInRange("2099-12-31", null, ZONE, NOW)).toThrow(/máximo/);
  });
});

describe("purchase date saved before the rule (QA round 6)", () => {
  it("a far date (2099) is flagged even when it did not change: time never takes it there", () => {
    expect(purchaseDateIssue("2099-12-31", "2099-12-31", ZONE, NOW)).toBe(
      "La fecha estimada de compra debe ser entre hoy y el 4 nov 2027 (máximo 12 meses)",
    );
    expect(() => assertPurchaseDateInRange("2099-12-31", "2099-12-31", ZONE, NOW)).toThrow();
  });

  it("replacing it with a date in range, or clearing it, is accepted", () => {
    expect(purchaseDateIssue("2027-03-15", "2099-12-31", ZONE, NOW)).toBeNull();
    expect(purchaseDateIssue(null, "2099-12-31", ZONE, NOW)).toBeNull();
  });
});
