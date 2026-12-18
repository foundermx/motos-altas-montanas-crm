import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Who is blocked from registering prospects and which overdue follow-ups cause it. */
const h = vi.hoisted(() => ({
  overdue: [] as Record<string, unknown>[],
  requests: [] as Record<string, unknown>[],
  wheres: [] as unknown[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    innerJoin: () => chain,
    leftJoin: () => chain,
    where: (w: unknown) => {
      h.wheres.push(w);
      return Object.assign(Promise.resolve(h.requests), chain);
    },
    orderBy: async () => h.overdue,
  };
  return { db: chain };
});

import type { TenantContext } from "@/lib/tenant/types";

import { listBlockedSellers } from "../queries/list-blocked-sellers";

const NOW = new Date("2026-12-17T18:01:00Z");
const member = (role: string, branchId: string | null) =>
  ({
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: `u-${role}`,
    role,
    branchId,
    tenant: { settings: { timezone: "America/Mexico_City" } },
  }) as unknown as TenantContext;
const director = member("admin", null);

const overdue = (id: string, seller: string, prospectBranchId = "b-centro") => ({
  id,
  title: `Llamar ${id}`,
  dueAt: new Date("2026-12-17T18:00:00Z"),
  userId: seller,
  name: seller,
  image: null,
  branchName: "Centro",
  prospectId: `p-${id}`,
  prospectFirstName: "Ana",
  prospectLastName: "López",
  prospectBranchId,
  prospectAssignedUserId: seller,
});
const params = (i: number) => new PgDialect().sqlToQuery(h.wheres[i] as SQL).params;

beforeEach(() => {
  h.overdue = [];
  h.requests = [];
  h.wheres = [];
});

describe("listBlockedSellers()", () => {
  it("groups the overdue follow-ups that block each seller, most overdue first", async () => {
    h.overdue = [overdue("1", "Beto"), overdue("2", "Ana"), overdue("3", "Ana")];
    const sellers = await listBlockedSellers(director, NOW);

    expect(sellers.map((s) => [s.name, s.overdueCount, s.access])).toEqual([
      ["Ana", 2, "blocked"],
      ["Beto", 1, "blocked"],
    ]);
    expect(sellers[0]?.followUps.map((f) => f.title)).toEqual(["Llamar 2", "Llamar 3"]);
    expect(sellers[1]?.followUps[0]).toMatchObject({
      prospectId: "p-1",
      prospectName: "Ana López",
    });
  });

  it("uses the rule of the block (pending, due before now) on the roles it applies to", async () => {
    await listBlockedSellers(director, NOW);
    expect(params(0)).toEqual(
      expect.arrayContaining([director.tenantId, "pending", NOW.toISOString(), "seller"]),
    );
    expect(params(0)).not.toContain("branch_manager");
    expect(params(0)).not.toContain("admin");
  });

  it("tells who already asked and who is authorized for today", async () => {
    h.overdue = [overdue("1", "Ana"), overdue("2", "Beto"), overdue("3", "Caro")];
    h.requests = [
      { sellerUserId: "Beto", status: "pending" },
      { sellerUserId: "Caro", status: "approved" },
      { sellerUserId: "Caro", status: "pending" },
    ];
    const sellers = await listBlockedSellers(director, NOW);
    expect(sellers.map((s) => s.access)).toEqual(["blocked", "requested", "authorized"]);
  });

  it("a branch manager only gets their branch, without details of another branch's leads", async () => {
    h.overdue = [overdue("1", "Ana"), overdue("2", "Ana", "b-norte")];
    const [ana] = await listBlockedSellers(member("branch_manager", "b-centro"), NOW);

    expect(params(0)).toContain("b-centro");
    // The count matches the block; the other branch's lead is only counted.
    expect(ana).toMatchObject({ overdueCount: 2, hiddenCount: 1 });
    expect(ana?.followUps.map((f) => f.id)).toEqual(["1"]);
  });

  it("is only for those who authorize", async () => {
    await expect(listBlockedSellers(member("seller", "b-centro"), NOW)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(h.wheres).toHaveLength(0);
  });
});
