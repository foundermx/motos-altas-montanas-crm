import { PgDialect } from "drizzle-orm/pg-core";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { TenantContext } from "@/lib/tenant/types";

import { CONVERSION_FORMULA, conversionRate } from "../lib/metrics";
import { prospectScopeWhere } from "../queries/shared";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";

const dialect = new PgDialect();
const render = (ctx: TenantContext, filters: Partial<DashboardFilters>) =>
  dialect.sqlToQuery(
    prospectScopeWhere(ctx, {
      range: { from: new Date(0), to: new Date(0) },
      ...filters,
    } as DashboardFilters),
  );

const T = "11111111-1111-4111-8111-111111111111";
const ctxFor = (role: string, userId: string) =>
  ({
    tenantId: T,
    userId,
    role,
    branchId: "b1",
    tenant: { settings: {} },
  }) as unknown as TenantContext;

describe("conversion: same formula for every role, only the scope changes", () => {
  it("a manager filtered by a seller narrows to exactly that seller's prospects", () => {
    const seller = render(ctxFor("seller", "s1"), {});
    const manager = render(ctxFor("branch_manager", "m1"), { assignedUserId: "s1" });
    // Both pin tenant + seller + live rows; the manager only adds its own branch (the seller's).
    expect(seller.params).toEqual(expect.arrayContaining([T, "s1"]));
    expect(manager.params).toEqual(expect.arrayContaining([T, "s1", "b1"]));
    expect(seller.sql).toContain('"assignedUserId" = $');
    expect(manager.sql).toContain('"assignedUserId" = $');
  });

  it("the rate is a pure function of the two counts and the formula is spelled out", () => {
    expect(conversionRate(2, 11)).toBe(18.2);
    expect(conversionRate(1, 1)).toBe(100);
    expect(CONVERSION_FORMULA).toMatch(/÷/);
  });
});
