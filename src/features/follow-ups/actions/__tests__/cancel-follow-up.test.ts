import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Follow-ups are never deleted: they are cancelled with a written reason, kept on the row and in
 * the activity log. Called directly, as a client skipping the UI would.
 */
const h = vi.hoisted(() => ({
  ctx: {
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "u-manager",
    role: "branch_manager",
    branchId: "b1",
    user: { mustChangePassword: false },
    tenant: { settings: { timezone: "America/Mexico_City" } },
  },
  sets: [] as Record<string, unknown>[],
  audits: [] as Record<string, unknown>[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/features/follow-ups/queries/get-follow-up-or-throw", () => ({
  getFollowUpOrThrow: async () => ({
    followUp: {
      id: "33333333-3333-4333-8333-333333333333",
      title: "Llamar",
      status: "pending",
      dueAt: new Date("2026-12-01T18:00:00.000Z"),
      overdueRescheduleCount: 0,
      assignedUserId: "u-seller",
      createdByUserId: "u-seller",
    },
    prospect: { id: "p1", branchId: "b1" },
  }),
}));
vi.mock("@/lib/audit", () => ({
  recordActivity: async (_tx: unknown, entry: Record<string, unknown>) => {
    h.audits.push(entry);
  },
}));
vi.mock("@/features/follow-ups/services/revalidate", () => ({ revalidateFollowUpPaths: () => {} }));
vi.mock("@/db/client", () => {
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => {
        h.sets.push(v);
        return { where: () => ({ returning: async () => [{ id: "fu-1" }] }) };
      },
    }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { cancelFollowUp } from "../cancel-follow-up";

const id = "33333333-3333-4333-8333-333333333333";

beforeEach(() => {
  h.sets = [];
  h.audits = [];
});

describe("cancelFollowUp()", () => {
  it("requires a written reason", async () => {
    expect(await cancelFollowUp({ id })).toMatchObject({
      status: "error",
      error: { code: "VALIDATION" },
    });
    expect(await cancelFollowUp({ id, reason: "no" })).toMatchObject({ status: "error" });
    expect(h.sets).toHaveLength(0);
  });

  it("cancels another seller's follow-up with the reason on the row and in the log", async () => {
    const r = await cancelFollowUp({ id, reason: "El cliente ya compró en otra agencia" });
    expect(r).toMatchObject({ status: "success" });
    expect(h.sets[0]).toMatchObject({ status: "cancelled" });
    expect(h.audits[0]).toMatchObject({
      action: "follow_up.cancelled",
      actorUserId: "u-manager",
      metadata: expect.objectContaining({ reason: "El cliente ya compró en otra agencia" }),
    });
  });

  it("there is no delete action any more", async () => {
    const path = "../delete-follow-up";
    await expect(import(/* @vite-ignore */ path)).rejects.toThrow();
  });
});
