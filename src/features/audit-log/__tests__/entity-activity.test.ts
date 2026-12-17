import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** A lead's history also shows the interactions a manager deleted (they leave its list). */
const h = vi.hoisted(() => ({ where: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    leftJoin: () => chain,
    where: (w: unknown) => {
      h.where = w;
      return chain;
    },
    orderBy: () => chain,
    limit: async () => [],
  };
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { getEntityActivity } from "../queries/list-activity";

const ctx = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  userId: "u-gerente",
  role: "branch_manager",
  branchId: "b-centro",
  tenant: { settings: {} },
} as unknown as TenantContext;
const render = () => new PgDialect().sqlToQuery(h.where as SQL);

beforeEach(() => {
  h.where = null;
});

describe("getEntityActivity()", () => {
  it("a lead's history includes the deletion of its interactions, still within the branch", async () => {
    await getEntityActivity(ctx, "prospect", "p1");
    const { sql, params } = render();
    expect(params).toEqual(
      expect.arrayContaining(["b-centro", "prospect", "p1", "interaction", "interaction.deleted"]),
    );
    expect(sql).toMatch(/->>'prospectId' = \$\d+/);
  });

  it("other entities only show their own entries", async () => {
    await getEntityActivity(ctx, "user", "u1");
    expect(render().params).not.toContain("interaction.deleted");
  });
});
