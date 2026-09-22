import { describe, expect, it } from "vitest";

import { isValidTimeZone, updateTenantSettingsSchema } from "../schemas/tenant-schema";

const base = { name: "Motos", timezone: "America/Mexico_City", currency: "mxn" };

describe("isValidTimeZone()", () => {
  it("accepts IANA zones and aliases", () => {
    for (const tz of ["America/Mexico_City", "UTC", "Etc/GMT+5", "Europe/Madrid"]) {
      expect(isValidTimeZone(tz)).toBe(true);
    }
  });
  it("rejects unknown zones", () => {
    for (const tz of ["Foo/Bar", "GMT-99", "'; drop table tenants; --", ""]) {
      expect(isValidTimeZone(tz)).toBe(false);
    }
  });
});

describe("updateTenantSettingsSchema", () => {
  it("normalizes the currency to upper case", () => {
    const r = updateTenantSettingsSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.currency).toBe("MXN");
  });
  it("rejects an unknown time zone", () => {
    const r = updateTenantSettingsSchema.safeParse({ ...base, timezone: "America/Nowhere" });
    expect(r.success).toBe(false);
  });
  it("rejects a malformed currency code", () => {
    for (const currency of ["12$", "MX", "MXNN", "m x"]) {
      expect(updateTenantSettingsSchema.safeParse({ ...base, currency }).success).toBe(false);
    }
  });
});
