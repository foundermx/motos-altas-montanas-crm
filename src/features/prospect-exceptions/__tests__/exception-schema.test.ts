import { describe, expect, it } from "vitest";

import {
  decideProspectExceptionSchema,
  requestProspectExceptionSchema,
} from "../schemas/exception-schema";

const id = "4b0c1c1e-8f7a-4b9e-9a51-6f1f3f1d2a10";

describe("authorization requests and decisions explain themselves (48)", () => {
  it("a seller's request needs a reason of 10+ characters", () => {
    expect(requestProspectExceptionSchema.safeParse({}).success).toBe(false);
    expect(requestProspectExceptionSchema.safeParse({ reason: "   corto   " }).success).toBe(false);
    expect(
      requestProspectExceptionSchema.safeParse({ reason: "Cliente en piso ahora" }).success,
    ).toBe(true);
  });

  it("rejecting needs a reason; approving does not", () => {
    expect(decideProspectExceptionSchema.safeParse({ id, decision: "reject" }).success).toBe(false);
    expect(
      decideProspectExceptionSchema.safeParse({ id, decision: "reject", reason: "no" }).success,
    ).toBe(false);
    const rejected = decideProspectExceptionSchema.safeParse({
      id,
      decision: "reject",
      reason: "  Primero completa los vencidos  ",
    });
    expect(rejected.success && rejected.data.decision === "reject" && rejected.data.reason).toBe(
      "Primero completa los vencidos",
    );
    expect(decideProspectExceptionSchema.safeParse({ id, decision: "approve" }).success).toBe(true);
  });
});
