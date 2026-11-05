import { describe, expect, it } from "vitest";

import { assertPurchaseDateNotPast } from "../purchase-date";

const ZONE = "America/Mexico_City";
// 2 am UTC del 5 de noviembre: en CDMX todavía es 4 de noviembre.
const NOW = new Date("2026-11-05T02:00:00.000Z");

describe("assertPurchaseDateNotPast()", () => {
  it("accepts today (tenant zone), the future and no date", () => {
    expect(() => assertPurchaseDateNotPast("2026-11-04", null, ZONE, NOW)).not.toThrow();
    expect(() => assertPurchaseDateNotPast("2030-01-15", null, ZONE, NOW)).not.toThrow();
    expect(() => assertPurchaseDateNotPast(null, "2020-01-01", ZONE, NOW)).not.toThrow();
  });

  it("rejects a past date", () => {
    expect(() => assertPurchaseDateNotPast("2026-11-03", null, ZONE, NOW)).toThrow(/ya pasó/);
    expect(() => assertPurchaseDateNotPast("2000-01-01", "2030-01-15", ZONE, NOW)).toThrow();
  });

  it("lets an unchanged old date stay", () => {
    expect(() => assertPurchaseDateNotPast("2026-01-01", "2026-01-01", ZONE, NOW)).not.toThrow();
  });
});
