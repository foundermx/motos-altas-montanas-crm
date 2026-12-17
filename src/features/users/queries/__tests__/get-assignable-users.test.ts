import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Only sellers can be responsible for a prospect: managers never appear as "vendedor". */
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
    orderBy: async () => h.rows,
  };
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { assertAssignable, getSellerOptions } from "../get-assignable-users";

const ctx = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "m1",
  role: "branch_manager",
  branchId: "b1",
  tenant: { settings: {} },
} as unknown as TenantContext;

const sql = () => new PgDialect().sqlToQuery(h.where as SQL);

beforeEach(() => {
  h.rows = [];
});

describe("seller pickers", () => {
  it("getSellerOptions asks the database for sellers only", async () => {
    await getSellerOptions(ctx);
    expect(sql().params).toContain("seller");
  });

  it("a deactivated seller is refused on the server: only active memberships are read", async () => {
    // The query filters inactive members out, so the deactivated seller comes back absent.
    await expect(
      assertAssignable(ctx, "u-baja", "b1", { sellersOnly: true }),
    ).rejects.toMatchObject({ code: "VALIDATION" });
    const q = sql();
    expect(q.sql).toMatch(/"memberships"."isActive" = \$\d+/);
    expect(q.params).toContain(true);
  });

  it("a prospect can only be given to a seller (validated on the server)", async () => {
    await expect(assertAssignable(ctx, "m2", "b1", { sellersOnly: true })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    expect(sql().params).toContain("seller");
  });
});
