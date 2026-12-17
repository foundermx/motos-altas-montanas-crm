import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** "Sin asignar" lists the old leads without a seller, never outside the actor's scope. */
const h = vi.hoisted(() => ({ where: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/users/queries/get-assignable-users", () => ({
  getSellerOptions: async () => [],
}));
vi.mock("@/db/client", () => {
  const chain: Record<string, unknown> = {};
  Object.assign(chain, {
    select: () => chain,
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    // The page query keeps chaining; the count query awaits right here.
    where: (w: unknown) => {
      h.where = w;
      return Object.assign(Promise.resolve([{ total: 0 }]), chain);
    },
    orderBy: () => chain,
    limit: () => chain,
    offset: async () => [],
  });
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { DEFAULT_PROSPECT_FILTERS, UNASSIGNED } from "../../schemas/prospect-filters-schema";
import { listProspects } from "../list-prospects";

const actor = (role: string, userId: string) =>
  ({
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId,
    role,
    branchId: "b-centro",
    tenant: { settings: {} },
  }) as unknown as TenantContext;
const render = () => new PgDialect().sqlToQuery(h.where as SQL);

beforeEach(() => {
  h.where = null;
});

describe("listProspects() with Sin asignar", () => {
  it("a branch manager gets the leads without a seller of their own branch only", async () => {
    await listProspects(actor("branch_manager", "u-gerente"), {
      ...DEFAULT_PROSPECT_FILTERS,
      assignedUserId: UNASSIGNED,
    });
    const { sql, params } = render();
    expect(sql).toMatch(/"prospects"."assignedUserId" is null/);
    expect(sql).toMatch(/"prospects"."branchId" = \$\d+/);
    expect(params).toContain("b-centro");
  });

  it("a seller stays pinned to their own leads, so nothing unassigned shows up", async () => {
    await listProspects(actor("seller", "u-vendedor"), {
      ...DEFAULT_PROSPECT_FILTERS,
      assignedUserId: UNASSIGNED,
    });
    const { sql, params } = render();
    expect(sql).toMatch(/"prospects"."assignedUserId" = \$\d+/);
    expect(params).toContain("u-vendedor");
  });
});
