import { describe, expect, it } from "vitest";

import {
  isValidTimeZone,
  tenantSettingsFormSchema,
  updateTenantSettingsSchema,
} from "../schemas/tenant-schema";

const base = {
  name: "Motos",
  timezone: "America/Mexico_City",
  currency: "mxn",
  activityRetentionMonths: "12",
  prospectDeleteAfterMonths: "2",
  prospectAutoDeleteMonths: "6",
  sessionIdleMinutes: "5",
  followUpRescheduleDays: "7",
};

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

  describe("activityRetentionMonths", () => {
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
      const { activityRetentionMonths: _omit, ...withoutRetention } = base;
      expect(updateTenantSettingsSchema.safeParse(withoutRetention).success).toBe(false);
    });
  });
});

describe("tenantSettingsFormSchema", () => {
  it("keeps the select value as a string and rejects unknown periods", () => {
    expect(tenantSettingsFormSchema.safeParse(base).success).toBe(true);
    expect(
      tenantSettingsFormSchema.safeParse({ ...base, activityRetentionMonths: "9" }).success,
    ).toBe(false);
  });

  describe("prospect retention", () => {
    it("accepts the offered options and normalizes them to numbers", () => {
      const r = updateTenantSettingsSchema.safeParse({
        ...base,
        prospectDeleteAfterMonths: "3",
        prospectAutoDeleteMonths: 12,
      });
      expect(r.success).toBe(true);
      if (r.success) {
        expect(r.data.prospectDeleteAfterMonths).toBe(3);
        expect(r.data.prospectAutoDeleteMonths).toBe(12);
      }
    });

    it("rejects unknown periods and an auto-delete not later than the manual minimum", () => {
      expect(
        updateTenantSettingsSchema.safeParse({ ...base, prospectDeleteAfterMonths: "5" }).success,
      ).toBe(false);
      expect(
        updateTenantSettingsSchema.safeParse({
          ...base,
          prospectDeleteAfterMonths: "3",
          prospectAutoDeleteMonths: "3",
        }).success,
      ).toBe(false);
      expect(
        tenantSettingsFormSchema.safeParse({
          ...base,
          prospectDeleteAfterMonths: "3",
          prospectAutoDeleteMonths: "3",
        }).success,
      ).toBe(false);
    });
  });
});
