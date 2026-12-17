import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";

import { assertCanCancel, isCancellation } from "../cancel-rules";

function code(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : "OTHER";
  }
  return "NONE";
}

describe("cancelling a lead", () => {
  it("only moving INTO not_interested is a cancellation", () => {
    expect(isCancellation("contacted", "not_interested")).toBe(true);
    expect(isCancellation("not_interested", "not_interested")).toBe(false);
    expect(isCancellation("not_interested", "contacted")).toBe(false);
  });

  it("only the responsible seller may cancel", () => {
    const reason = "No contestó en cinco intentos";
    expect(assertCanCancel("u1", { assignedUserId: "u1" }, reason)).toBe(reason);
    expect(code(() => assertCanCancel("mgr", { assignedUserId: "u1" }, reason))).toBe("FORBIDDEN");
    expect(code(() => assertCanCancel("mgr", { assignedUserId: null }, reason))).toBe("FORBIDDEN");
  });

  it("requires a written reason of at least 10 characters", () => {
    expect(code(() => assertCanCancel("u1", { assignedUserId: "u1" }, ""))).toBe("VALIDATION");
    expect(code(() => assertCanCancel("u1", { assignedUserId: "u1" }, "  no  "))).toBe(
      "VALIDATION",
    );
  });

  it("says how many characters it takes", () => {
    expect(() => assertCanCancel("u1", { assignedUserId: "u1" }, "corto")).toThrow(
      expect.objectContaining({ fieldErrors: { lostReason: ["Escribe al menos 10 caracteres"] } }),
    );
  });
});
