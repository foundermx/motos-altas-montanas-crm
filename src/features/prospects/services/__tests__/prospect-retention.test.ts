import { describe, expect, it } from "vitest";

import {
  canDeleteProspectNow,
  DEFAULT_PROSPECT_AUTO_DELETE_MONTHS,
  DEFAULT_PROSPECT_DELETE_AFTER_MONTHS,
  manualDeleteAvailableAt,
  tenantProspectAutoDeleteMonths,
  tenantProspectDeleteAfterMonths,
} from "../prospect-retention";
import { normalizePersonName } from "../normalize-name";

describe("prospect retention settings", () => {
  it("defaults to 2 months (manual) and 6 months (automatic)", () => {
    expect(DEFAULT_PROSPECT_DELETE_AFTER_MONTHS).toBe(2);
    expect(DEFAULT_PROSPECT_AUTO_DELETE_MONTHS).toBe(6);
    expect(tenantProspectDeleteAfterMonths({})).toBe(2);
    expect(tenantProspectAutoDeleteMonths({})).toBe(6);
  });

  it("honors valid tenant values and ignores invalid ones", () => {
    expect(tenantProspectDeleteAfterMonths({ prospectDeleteAfterMonths: 3 })).toBe(3);
    expect(tenantProspectDeleteAfterMonths({ prospectDeleteAfterMonths: 7 })).toBe(2);
    expect(tenantProspectAutoDeleteMonths({ prospectAutoDeleteMonths: 12 })).toBe(12);
    expect(tenantProspectAutoDeleteMonths({ prospectAutoDeleteMonths: 1 })).toBe(6);
  });
});

describe("manual deletion window", () => {
  const lastActivity = new Date("2026-08-10T15:00:00Z");

  it("opens N months after the last activity", () => {
    expect(manualDeleteAvailableAt(lastActivity, 2).toISOString()).toBe("2026-10-10T15:00:00.000Z");
    expect(canDeleteProspectNow(lastActivity, 2, new Date("2026-10-09T15:00:00Z"))).toBe(false);
    expect(canDeleteProspectNow(lastActivity, 2, new Date("2026-10-10T15:00:00Z"))).toBe(true);
  });
});

describe("normalizePersonName()", () => {
  it("ignores case, accents and extra spaces", () => {
    expect(normalizePersonName("  José ", "Pérez  Núñez")).toBe("jose perez nunez");
    expect(normalizePersonName("JOSE", "PEREZ NUNEZ")).toBe("jose perez nunez");
    expect(normalizePersonName("Ana")).toBe("ana");
  });
});
