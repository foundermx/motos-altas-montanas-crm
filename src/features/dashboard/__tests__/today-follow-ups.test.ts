import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The "Hoy" panel lists what the follow-ups KPI counts: the actor's scope (a manager's whole
 * branch, not only their own follow-ups), overdue = before now, today = until the end of the day
 * in the tenant's zone (same `agendaBounds` as /follow-ups).
 */
const h = vi.hoisted(() => ({ where: null as unknown, rows: [] as Record<string, unknown>[] }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    innerJoin: () => chain,
    where: (w: unknown) => {
      h.where = w;
      return chain;
    },
    orderBy: () => chain,
    limit: async () => h.rows,
  };
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { getTodayFollowUps } from "../queries/get-today-follow-ups";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";

const ctx = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-gerente",
  role: "branch_manager",
  branchId: "b-centro",
  tenant: { settings: { timezone: "America/Mexico_City" } },
} as unknown as TenantContext;
const filters = {
  range: { from: new Date(0), to: new Date(0) },
  branchId: null,
  assignedUserId: null,
} as DashboardFilters;
const where = () => new PgDialect().sqlToQuery(h.where as SQL);

const row = (id: string, dueAt: string) => ({
  id,
  title: id,
  dueAt: new Date(dueAt),
  prospectId: "p1",
  firstName: "Ana",
  lastName: "Prueba",
  total: 2,
  overdue: 1,
});

beforeEach(() => {
  // 23:50 of December 16 in Mexico City (05:50 UTC on December 17).
  vi.useFakeTimers({ now: new Date("2026-12-17T05:50:00Z"), toFake: ["Date"] });
  h.rows = [];
});
afterEach(() => vi.useRealTimers());

describe("getTodayFollowUps()", () => {
  it("a manager sees the branch's follow-ups, not only the ones assigned to them", async () => {
    await getTodayFollowUps(ctx, filters);
    const { params } = where();
    expect(params).toContain("b-centro");
    expect(params).not.toContain("u-gerente");
  });

  it("near midnight in Mexico: yesterday is overdue, tonight is today, tomorrow is left out", async () => {
    h.rows = [
      row("ayer 23:40", "2026-12-16T05:40:00Z"), // December 15, 23:40 in Mexico City
      row("hoy 23:55", "2026-12-17T05:55:00Z"), // December 16, 23:55 in Mexico City
    ];
    const result = await getTodayFollowUps(ctx, filters);

    expect(result.items.map((i) => [i.title, i.overdue])).toEqual([
      ["ayer 23:40", true],
      ["hoy 23:55", false],
    ]);
    expect(result).toMatchObject({ overdue: 1, today: 1 });
    // The upper bound is the end of December 16 in Mexico City: 00:05 on the 17th is tomorrow.
    expect(where().params).toContain("2026-12-17T05:59:59.999Z");
  });
});
