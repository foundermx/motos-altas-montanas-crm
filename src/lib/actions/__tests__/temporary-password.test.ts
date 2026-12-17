import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

/** A member signed in with a temporary password (set by a manager) can only change it. */
const h = vi.hoisted(() => ({ mustChangePassword: true }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/tenant/get-tenant-context", () => ({
  requireTenantContext: async () => ({
    tenantId: "t1",
    userId: "u1",
    role: "seller",
    branchId: "b1",
    user: {
      id: "u1",
      name: "Ana",
      email: "a@x.mx",
      image: null,
      mustChangePassword: h.mustChangePassword,
    },
    tenant: { settings: {} },
  }),
}));

import { runAction } from "../run-action";

const schema = z.object({});
const handler = async () => "done";

describe("runAction() with a temporary password", () => {
  it("refuses every other action until the password is changed", async () => {
    h.mustChangePassword = true;
    expect(await runAction({ schema, handler }, {})).toMatchObject({
      status: "error",
      error: { code: "FORBIDDEN", message: expect.stringMatching(/contraseña/) },
    });
  });

  it("lets the password change itself through", async () => {
    h.mustChangePassword = true;
    expect(await runAction({ schema, handler, allowTemporaryPassword: true }, {})).toMatchObject({
      status: "success",
      data: "done",
    });
  });

  it("is transparent once the password is the member's own", async () => {
    h.mustChangePassword = false;
    expect(await runAction({ schema, handler }, {})).toMatchObject({ status: "success" });
  });
});
