import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Deactivating a member who still owns live prospects or pending follow-ups requires naming who
 * receives them (called directly, skipping the dialog).
 */
const h = vi.hoisted(() => ({
  work: { prospects: 0, followUps: 0 },
  updates: [] as Record<string, unknown>[],
  transfers: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({
  requireTenantContext: async () => ({
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "u-admin",
    role: "admin",
    branchId: null,
    user: { mustChangePassword: false },
    tenant: { settings: {} },
  }),
}));
vi.mock("@/lib/auth/revoke-user-sessions", () => ({ revokeUserSessions: async () => undefined }));
vi.mock("@/lib/audit", () => ({ recordActivity: async () => undefined }));
vi.mock("../../queries/get-membership-or-throw", () => ({
  getMembershipOrThrow: async () => ({
    id: "22222222-2222-4222-8222-222222222222",
    userId: "u-seller",
    name: "Vendedor",
    role: "seller",
    branchId: "b1",
    isActive: true,
  }),
  countActiveAdmins: async () => 1,
}));
vi.mock("../../services/transfer-user-work", () => ({
  countUserWork: async () => h.work,
  transferUserWork: async () => {
    h.transfers++;
    return { prospects: h.work.prospects, followUps: h.work.followUps, targetName: "Otro" };
  },
}));
vi.mock("@/db/client", () => {
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => {
        h.updates.push(v);
        return { where: async () => undefined };
      },
    }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { setMembershipActive } from "../set-membership-active";

const id = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  h.updates = [];
  h.transfers = 0;
});

describe("setMembershipActive() — deactivation", () => {
  it("refuses to deactivate someone with open work unless it is transferred", async () => {
    h.work = { prospects: 2, followUps: 1 };
    const r = await setMembershipActive({ id, isActive: false });
    expect(r).toMatchObject({ status: "error", error: { code: "VALIDATION" } });
    expect(h.updates).toHaveLength(0);
  });

  it("deactivates once a receiver is named, moving the work", async () => {
    h.work = { prospects: 2, followUps: 1 };
    const r = await setMembershipActive({ id, isActive: false, transferToUserId: "u-other" });
    expect(r).toMatchObject({ status: "success" });
    expect(h.transfers).toBe(1);
    expect(h.updates[0]).toMatchObject({ isActive: false });
  });

  it("deactivates without a receiver when there is nothing to hand over", async () => {
    h.work = { prospects: 0, followUps: 0 };
    const r = await setMembershipActive({ id, isActive: false });
    expect(r).toMatchObject({ status: "success" });
  });
});
