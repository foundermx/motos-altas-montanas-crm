import { beforeEach, describe, expect, it, vi } from "vitest";

import { followUps } from "@/db/schema/follow-ups";

/**
 * changeProspectStage called as each actor would (the UI is skipped): who may move a lead to
 * No interesado, and what happens to its open follow-ups. Branch scope comes from the real
 * `getProspectOrThrow`; only the database is faked.
 */
const ids = {
  prospect: "44444444-4444-4444-8444-444444444444",
  interested: "55555555-5555-4555-8555-555555555555",
  lost: "66666666-6666-4666-8666-666666666666",
};

const h = vi.hoisted(() => ({
  ctx: {} as Record<string, unknown>,
  prospect: {} as Record<string, unknown>,
  followUps: [] as { id: string; title: string; status: string }[],
  inserts: [] as Record<string, unknown>[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/features/catalogs/queries/get-catalog-options", () => ({
  getStageOrThrow: async (_ctx: unknown, id: string) =>
    id === ids.lost
      ? { id, name: "No interesado", category: "not_interested", isActive: true }
      : { id, name: "Interesado", category: "interested", isActive: true },
}));
vi.mock("@/db/client", () => {
  const tx = {
    // getProspectOrThrow: select().from().where().limit(1)
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => [h.prospect] }) }),
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => ({
        where: () => {
          const closed =
            table === followUps && values.status === "cancelled"
              ? h.followUps.filter((f) => f.status === "pending")
              : [];
          for (const f of closed) f.status = "cancelled";
          return Object.assign(Promise.resolve(), { returning: async () => closed });
        },
      }),
    }),
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        h.inserts.push(v);
        return { returning: async () => [{ id: "audit-row" }] };
      },
    }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { changeProspectStage } from "../change-prospect-stage";

const T1 = "11111111-1111-4111-8111-111111111111";

function actor(userId: string, role: string, branchId: string | null) {
  return {
    tenantId: T1,
    userId,
    role,
    branchId,
    user: { mustChangePassword: false },
    tenant: { settings: {} },
  };
}

const pending = () => h.followUps.filter((f) => f.status === "pending").length;
const cancel = () =>
  changeProspectStage({
    prospectId: ids.prospect,
    stageId: ids.lost,
    lostReason: "Ya compró en otra agencia",
  });

beforeEach(() => {
  h.prospect = {
    id: ids.prospect,
    tenantId: T1,
    branchId: "b-centro",
    assignedUserId: null, // an old "Sin asignar" lead
    stageId: ids.interested,
    firstName: "Ana",
    lastName: "Prueba",
    convertedAt: null,
    deletedAt: null,
  };
  h.followUps = [
    { id: "f1", title: "Llamar", status: "pending" },
    { id: "f2", title: "Enviar cotización", status: "pending" },
  ];
  h.inserts = [];
});

describe("changeProspectStage() to No interesado", () => {
  it("the manager of the lead's branch cancels it, seller or not; its open follow-ups close", async () => {
    h.ctx = actor("u-gerente-centro", "branch_manager", "b-centro");
    expect(pending()).toBe(2);

    expect(await cancel()).toMatchObject({ status: "success", data: { changed: true } });

    expect(pending()).toBe(0);
    // The lead's history shows the move and who made it.
    expect(h.inserts).toContainEqual(
      expect.objectContaining({
        action: "prospect.stage_changed",
        actorUserId: "u-gerente-centro",
        changes: { stage: { from: "Interesado", to: "No interesado" } },
      }),
    );
    expect(h.inserts.filter((i) => i.action === "follow_up.cancelled")).toHaveLength(2);
  });

  it("the manager of another branch gets NOT_FOUND and nothing changes", async () => {
    h.ctx = actor("u-gerente-norte", "branch_manager", "b-norte");
    expect(await cancel()).toMatchObject({ status: "error", error: { code: "NOT_FOUND" } });
    expect(pending()).toBe(2);
    expect(h.inserts).toHaveLength(0);
  });

  it("a seller who is not responsible for the lead cannot cancel it", async () => {
    h.prospect.assignedUserId = "u-vendedor1";
    h.ctx = actor("u-vendedor2", "seller", "b-centro");
    expect(await cancel()).toMatchObject({ status: "error" });
    expect(pending()).toBe(2);
    expect(h.inserts).toHaveLength(0);
  });
});
