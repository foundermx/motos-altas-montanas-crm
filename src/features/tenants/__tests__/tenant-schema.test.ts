import { describe, expect, it } from "vitest";

import { tenantSettingsFormSchema, updateTenantSettingsSchema } from "../schemas/tenant-schema";

const base = { name: "Motos", timezone: "America/Mexico_City", currency: "mxn" };

describe("updateTenantSettingsSchema.activityRetentionMonths", () => {
  it("accepts the offered options as strings (form) or numbers", () => {
    for (const value of ["3", "6", "12", "24", 12, " 24 "]) {
      const r = updateTenantSettingsSchema.safeParse({ ...base, activityRetentionMonths: value });
      expect(r.success, String(value)).toBe(true);
      if (r.success) expect(r.data.activityRetentionMonths).toBe(Number(value));
    }
  });

  it("rejects anything outside the options", () => {
    for (const value of ["7", "0", "-12", "12x", "", 1.5, 120]) {
      const r = updateTenantSettingsSchema.safeParse({ ...base, activityRetentionMonths: value });
      expect(r.success, String(value)).toBe(false);
    }
    expect(updateTenantSettingsSchema.safeParse(base).success).toBe(false);
  });
});

describe("tenantSettingsFormSchema", () => {
  it("keeps the select value as a string and rejects unknown periods", () => {
    expect(
      tenantSettingsFormSchema.safeParse({ ...base, activityRetentionMonths: "12" }).success,
    ).toBe(true);
    expect(
      tenantSettingsFormSchema.safeParse({ ...base, activityRetentionMonths: "9" }).success,
    ).toBe(false);
  });
});
