import { TZDate } from "@date-fns/tz";
import { describe, expect, it } from "vitest";

import type { TenantContext } from "@/lib/tenant/types";

import {
  dashboardFiltersKey,
  parseDashboardFilters,
  resolveDashboardFilters,
} from "../schemas/dashboard-filters-schema";

const T1 = "11111111-1111-4111-8111-111111111111";
const B1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function ctx(role: TenantContext["role"], branchId: string | null, userId = "u-1"): TenantContext {
  return {
    userId,
    user: { id: userId, name: "U", email: "u@x.local", image: null, mustChangePassword: false },
    tenantId: T1,
    tenant: { id: T1, name: "T", slug: "t", settings: { timezone: TZ } },
    membershipId: "m-1",
    role,
    branchId,
    branchName: null,
    memberships: [],
  };
}

const TZ = "America/Mexico_City";
const NOW = new Date(2026, 8, 15, 12, 0, 0); // 15 sep 2026 (local)
/** Calendar view of an instant in the tenant time zone (tests must not depend on the process zone). */
const inTz = (d: Date) => new TZDate(d, TZ);

describe("parseDashboardFilters()", () => {
  it("defaults to month with no filters", () => {
    expect(parseDashboardFilters({})).toEqual({
      period: "month",
      from: null,
      to: null,
      branchId: null,
      assignedUserId: null,
    });
  });

  it("parses a valid custom range as local calendar days", () => {
    const r = parseDashboardFilters({ period: "custom", from: "2026-09-01", to: "2026-09-10" });
    expect(r.period).toBe("custom");
    expect(r.from?.getFullYear()).toBe(2026);
    expect(r.from?.getMonth()).toBe(8);
    expect(r.from?.getDate()).toBe(1);
    expect(r.to?.getDate()).toBe(10);
  });

  it("drops invalid values instead of failing", () => {
    const r = parseDashboardFilters({
      period: "yearly",
      from: "not-a-date",
      to: "2026-13-45",
      branchId: "nope",
      assignedUserId: ["u-2", "u-3"],
    });
    expect(r.period).toBe("month");
    expect(r.from).toBeNull();
    expect(r.to).toBeNull();
    expect(r.branchId).toBeNull();
    expect(r.assignedUserId).toBe("u-2");
  });

  it("accepts uuid branch ids and takes the first repeated param", () => {
    const r = parseDashboardFilters({ branchId: [B1, B2], period: "week" });
    expect(r.branchId).toBe(B1);
    expect(r.period).toBe("week");
  });
});

describe("resolveDashboardFilters()", () => {
  it("resolves the month range by default", () => {
    const f = resolveDashboardFilters(ctx("admin", null), parseDashboardFilters({}), [], NOW);
    expect(f.range.from.getTime()).toBe(new TZDate(2026, 8, 1, 0, 0, 0, 0, TZ).getTime());
    expect(inTz(f.range.to).getMonth()).toBe(8);
    expect(inTz(f.range.to).getDate()).toBe(30);
  });

  it("tenant-wide roles may narrow by branch and by an allowed user", () => {
    const f = resolveDashboardFilters(
      ctx("general_manager", null),
      parseDashboardFilters({ branchId: B2, assignedUserId: "u-9" }),
      ["u-9"],
      NOW,
    );
    expect(f.branchId).toBe(B2);
    expect(f.assignedUserId).toBe("u-9");
  });

  it("ignores an assignedUserId outside the allowed list", () => {
    const f = resolveDashboardFilters(
      ctx("branch_manager", B1),
      parseDashboardFilters({ assignedUserId: "u-other" }),
      ["u-9"],
      NOW,
    );
    expect(f.assignedUserId).toBeNull();
  });

  it("branch managers never get a branch filter (scope pins the branch)", () => {
    const f = resolveDashboardFilters(
      ctx("branch_manager", B1),
      parseDashboardFilters({ branchId: B2 }),
      [],
      NOW,
    );
    expect(f.branchId).toBeNull();
  });

  it("sellers are pinned to themselves whatever the URL says", () => {
    const f = resolveDashboardFilters(
      ctx("seller", B1, "u-seller"),
      parseDashboardFilters({ assignedUserId: "u-other", branchId: B2 }),
      ["u-other"],
      NOW,
    );
    expect(f.assignedUserId).toBe("u-seller");
    expect(f.branchId).toBeNull();
  });

  it("custom range swaps inverted dates and falls back to sane defaults", () => {
    const f = resolveDashboardFilters(
      ctx("admin", null),
      parseDashboardFilters({ period: "custom", from: "2026-09-10", to: "2026-09-01" }),
      [],
      NOW,
    );
    expect(inTz(f.range.from).getDate()).toBe(1);
    expect(inTz(f.range.to).getDate()).toBe(10);
    expect(inTz(f.range.to).getHours()).toBe(23);
  });

  it("produces a stable key", () => {
    const a = resolveDashboardFilters(ctx("admin", null), parseDashboardFilters({}), [], NOW);
    const b = resolveDashboardFilters(ctx("admin", null), parseDashboardFilters({}), [], NOW);
    expect(dashboardFiltersKey(a)).toBe(dashboardFiltersKey(b));
    expect(dashboardFiltersKey(a)).toContain("month|");
  });
});
