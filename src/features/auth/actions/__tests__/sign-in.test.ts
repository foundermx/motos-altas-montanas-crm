import { APIError } from "better-auth/api";
import { describe, expect, it, vi } from "vitest";

/** The sign-in form tells a deactivated member why they cannot enter (not "wrong password"). */
const h = vi.hoisted(() => ({ error: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/auth/auth", () => ({
  auth: {
    api: {
      signInEmail: async () => {
        throw h.error;
      },
    },
  },
}));

import { INACTIVE_MEMBER_CODE, INACTIVE_MEMBER_MESSAGE } from "@/lib/auth/membership-gate";

import { signIn } from "../sign-in";

function form(email: string) {
  const data = new FormData();
  data.set("email", email);
  data.set("password", "Password123!");
  return data;
}

describe("signIn()", () => {
  it("a deactivated member gets a clear refusal", async () => {
    h.error = new APIError("FORBIDDEN", {
      code: INACTIVE_MEMBER_CODE,
      message: INACTIVE_MEMBER_MESSAGE,
    });
    expect(await signIn(null, form("baja@demo.local"))).toMatchObject({
      status: "error",
      error: { code: "FORBIDDEN", message: INACTIVE_MEMBER_MESSAGE },
    });
  });

  it("a wrong password keeps the generic message", async () => {
    h.error = new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD" });
    expect(await signIn(null, form("vendedor1@demo.local"))).toMatchObject({
      status: "error",
      error: { code: "UNAUTHENTICATED", message: "Correo o contraseña incorrectos" },
    });
  });
});
