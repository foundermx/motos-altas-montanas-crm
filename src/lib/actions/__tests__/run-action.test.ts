import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";

import { WHATSAPP_PHONE_UNIQUE } from "@/db/schema/memberships";

import { handleActionError } from "../run-action";

vi.mock("server-only", () => ({}));

/** Drizzle wraps every driver error; the Postgres one (code, constraint_name) is its `cause`. */
const pgError = (code: string, constraint_name: string) =>
  new DrizzleQueryError(
    "update ...",
    [],
    Object.assign(new Error("pg"), { code, constraint_name }),
  );

describe("handleActionError", () => {
  it("maps a duplicate WhatsApp number to the whatsappPhone field", () => {
    const message = "Ese número de WhatsApp ya lo tiene otro usuario";
    expect(handleActionError(pgError("23505", WHATSAPP_PHONE_UNIQUE))).toEqual({
      status: "error",
      error: { code: "CONFLICT", message, fieldErrors: { whatsappPhone: [message] } },
    });
  });

  it("unwraps Drizzle errors for any other unique violation", () => {
    expect(handleActionError(pgError("23505", "branches_tenant_id_name_unique"))).toEqual({
      status: "error",
      error: { code: "CONFLICT", message: "Ya existe un registro con esos datos" },
    });
  });
});
