import { beforeEach, describe, expect, it, vi } from "vitest";

/** "Reasignar a…" (U14): all or nothing, with the same scope check per lead as one by one. */
const h = vi.hoisted(() => ({
  ctx: {} as Record<string, unknown>,
  leads: new Map<string, Record<string, unknown>>(),
  written: [] as string[],
  assignable: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/db/client", () => ({
  db: { transaction: async (fn: (t: unknown) => unknown) => fn({}) },
}));
vi.mock("../../queries/get-prospect-or-throw", async () => {
  const { AppError } = await import("@/lib/errors/app-error");
  return {
    getProspectOrThrow: async (_ctx: unknown, id: string) => {
      const lead = h.leads.get(id);
      if (!lead) throw AppError.notFound("Prospecto");
      return lead;
    },
  };
});
vi.mock("../../services/assign-leads", () => ({
  prepareAssignment: async (_ctx: unknown, leads: { branchId: string }[]) => {
    h.assignable.push(...leads.map((l) => l.branchId));
    return {};
  },
  writeAssignment: async (_tx: unknown, _ctx: unknown, lead: { id: string }) => {
    h.written.push(lead.id);
  },
}));

import { assignProspects } from "../assign-prospect";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const FOREIGN = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  h.ctx = { role: "branch_manager", user: { mustChangePassword: false } };
  h.written.length = 0;
  h.leads = new Map([
    [A, { id: A, branchId: "b1", assignedUserId: null }],
    [B, { id: B, branchId: "b1", assignedUserId: "u-bea" }],
  ]);
});

describe("assignProspects()", () => {
  it("moves the chosen leads and skips the ones that seller already has", async () => {
    expect(await assignProspects({ ids: [A, B, A], assignedUserId: "u-bea" })).toMatchObject({
      status: "success",
      data: { changed: 1 },
    });
    expect(h.written).toEqual([A]);
  });

  it("one lead out of scope fails the whole request, with nothing written", async () => {
    expect(await assignProspects({ ids: [A, FOREIGN], assignedUserId: "u-caro" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    expect(h.written).toHaveLength(0);
  });

  it("a seller cannot reassign", async () => {
    h.ctx = { role: "seller", user: { mustChangePassword: false } };
    expect(await assignProspects({ ids: [A], assignedUserId: "u-caro" })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });
});
