import { beforeEach, describe, expect, it, vi } from "vitest";

/** "Despedir": the server rules, called directly (skipping the dialog). */
const h = vi.hoisted(() => ({
  closed: 0,
  updates: [] as Record<string, unknown>[],
  notified: 0,
  role: "admin",
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({
  requireTenantContext: async () => ({
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "u-admin",
    role: h.role,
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
  closePendingRequests: async () => {
    h.closed++;
  },
  releaseUserWork: async () => [{ id: "p1" }, { id: "p2" }],
}));
vi.mock("../../services/released-leads-notice", () => ({
  notifyReleasedLeads: async (...args: unknown[]) => {
    h.notified = (args[3] as unknown[]).length;
  },
}));
vi.mock("@/db/client", () => {
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => {
        h.updates.push(v);
        return { where: () => ({ returning: async () => [{ id: "m" }] }) };
      },
    }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { removeMember } from "../remove-member";

const id = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  h.role = "admin";
  h.updates = [];
  h.notified = 0;
  h.closed = 0;
});

describe("removeMember()", () => {
  it("frees the open leads, tells the managers, marks the member and frees their WhatsApp", async () => {
    const r = await removeMember({ id });
    expect(r).toMatchObject({ status: "success", data: { releasedProspects: 2 } });
    expect(h.notified).toBe(2);
    expect(h.closed).toBe(1);
    expect(h.updates.at(-1)).toMatchObject({
      isActive: false,
      removedAt: expect.any(Date),
      whatsappPhone: null,
    });
  });

  it("only the admin: a supervisor may deactivate but not dismiss", async () => {
    h.role = "general_manager";
    expect(await removeMember({ id })).toMatchObject({
      status: "error",
      error: { code: "FORBIDDEN" },
    });
    expect(h.updates).toHaveLength(0);
  });
});
