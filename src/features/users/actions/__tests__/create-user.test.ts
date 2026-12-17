import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * An email that already belongs to another organization is refused: no membership is created, so
 * that person gets no access here (and their password is never touched). The message does not
 * reveal the other organization.
 */
const h = vi.hoisted(() => ({ foreign: 0, transactions: 0, signUps: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({
  requireTenantContext: async () => ({
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "u-admin",
    role: "admin",
    branchId: null,
    user: { mustChangePassword: false },
    tenant: { name: "Motos", settings: {} },
  }),
}));
vi.mock("@/lib/auth/auth", () => ({
  auth: {
    api: {
      signUpEmail: async () => {
        h.signUps++;
        return { user: { id: "u-new" } };
      },
    },
  },
}));
vi.mock("@/lib/auth/set-user-password", () => ({ markPasswordTemporary: async () => undefined }));
vi.mock("@/lib/audit", () => ({ recordActivity: async () => undefined }));
vi.mock("../../services/welcome-email", () => ({ sendWelcomeEmail: async () => true }));
vi.mock("@/db/client", () => {
  const chain = {
    select: () => chain,
    from: () => chain,
    where: async () => [{ count: h.foreign }],
  };
  return {
    db: {
      ...chain,
      query: {
        users: { findFirst: async () => ({ id: "u-otra-org", name: "Otra Persona" }) },
        memberships: { findFirst: async () => undefined },
      },
      transaction: async () => {
        h.transactions++;
        return "m-new";
      },
    },
  };
});

import { createUser } from "../create-user";

const input = {
  name: "Otra Persona",
  email: "otra@empresa.com",
  password: "Temporal123!",
  role: "general_manager",
};

beforeEach(() => {
  h.transactions = 0;
  h.signUps = 0;
});

describe("createUser() with an email already in use", () => {
  it("refuses one that belongs to another organization: no membership, no access", async () => {
    h.foreign = 1;
    const result = await createUser(input);
    expect(result).toMatchObject({ status: "error", error: { code: "CONFLICT" } });
    expect(result.status === "error" && result.error.message).not.toMatch(/organizaci/i);
    expect(h.transactions).toBe(0);
    expect(h.signUps).toBe(0);
  });

  it("attaches an identity no other organization holds (a removed member coming back)", async () => {
    h.foreign = 0;
    expect(await createUser(input)).toMatchObject({ status: "success" });
    expect(h.transactions).toBe(1);
  });
});
