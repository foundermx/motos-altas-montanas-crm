import { describe, expect, it, vi } from "vitest";

/** The creation gate decides when an approved exception is needed and used (51). */
const h = vi.hoisted(() => ({ overdue: 0, queries: 0 }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ db: {} }));
vi.mock("@/features/follow-ups/queries/count-overdue-follow-ups", () => ({
  countOverdueFollowUps: async () => h.overdue,
}));

import { getCreationGate } from "../services/creation-gate";

const expiresAt = new Date("2026-12-18T05:59:59.999Z");
/** A fake executor answering the approved-exception and pending-request lookups in order. */
function executor(answers: unknown[][]) {
  return {
    select: () => {
      h.queries++;
      const rows = answers.shift() ?? [];
      const q: Record<string, unknown> = {};
      for (const m of ["from", "where", "orderBy"]) q[m] = () => q;
      q.limit = async () => rows;
      return q;
    },
  } as never;
}
const seller = { tenantId: "t1", userId: "u-seller", role: "seller" } as never;

describe("getCreationGate() (51)", () => {
  it("no overdue ⇒ open, and an approval waiting for the seller is never looked up or used", async () => {
    h.overdue = 0;
    h.queries = 0;
    expect(await getCreationGate(seller, executor([[{ id: "e1", expiresAt }]]))).toEqual({
      kind: "open",
    });
    expect(h.queries).toBe(0);
  });

  it("overdue with a live approval ⇒ the alta uses it", async () => {
    h.overdue = 3;
    expect(await getCreationGate(seller, executor([[{ id: "e1", expiresAt }]]))).toEqual({
      kind: "exception",
      overdue: 3,
      exceptionId: "e1",
      expiresAt,
    });
  });

  it("overdue without approval ⇒ blocked, showing the pending request if any", async () => {
    h.overdue = 7;
    const createdAt = new Date("2026-12-17T23:28:00.000Z");
    expect(await getCreationGate(seller, executor([[], [{ id: "r1", createdAt }]]))).toEqual({
      kind: "blocked",
      overdue: 7,
      pendingRequest: { id: "r1", createdAt },
    });
  });

  it("managers and up are never blocked", async () => {
    h.overdue = 9;
    for (const role of ["branch_manager", "general_manager", "admin"]) {
      expect(
        await getCreationGate({ tenantId: "t1", userId: "u", role } as never, executor([])),
      ).toEqual({ kind: "open" });
    }
  });
});
