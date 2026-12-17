import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors/app-error";

import { assertCanCancel, isCancellation } from "../cancel-rules";

const seller = { userId: "u1", role: "seller" } as const;
const otherSeller = { userId: "u2", role: "seller" } as const;
const manager = { userId: "mgr", role: "branch_manager" } as const;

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

  it("its seller or a manager may cancel, with or without a seller; another seller may not", () => {
    const reason = "No contestó en cinco intentos";
    expect(assertCanCancel(seller, { assignedUserId: "u1" }, reason)).toBe(reason);
    expect(assertCanCancel(manager, { assignedUserId: "u1" }, reason)).toBe(reason);
    expect(assertCanCancel(manager, { assignedUserId: null }, reason)).toBe(reason);
    expect(code(() => assertCanCancel(otherSeller, { assignedUserId: "u1" }, reason))).toBe(
      "FORBIDDEN",
    );
    expect(code(() => assertCanCancel(otherSeller, { assignedUserId: null }, reason))).toBe(
      "FORBIDDEN",
    );
  });

  it("requires a written reason of at least 10 characters, from managers too", () => {
    expect(code(() => assertCanCancel(seller, { assignedUserId: "u1" }, ""))).toBe("VALIDATION");
    expect(code(() => assertCanCancel(manager, { assignedUserId: null }, "  no  "))).toBe(
      "VALIDATION",
    );
  });

  it("says how many characters it takes", () => {
    expect(() => assertCanCancel(seller, { assignedUserId: "u1" }, "corto")).toThrow(
      expect.objectContaining({ fieldErrors: { lostReason: ["Escribe al menos 10 caracteres"] } }),
    );
  });
});
