import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Calls `decideProspectException` directly (as a client skipping the UI would), with the session
 * and the database replaced by doubles (51): who may decide whose request, when an approval
 * expires, and what deciding does when it is no longer needed.
 */
const h = vi.hoisted(() => {
  const tenantId = "11111111-1111-4111-8111-111111111111";
  return {
    tenantId,
    ctx: {} as Record<string, unknown>,
    request: null as Record<string, unknown> | null,
    /** Rows the conditional `update … where status = 'pending'` matches (0 = someone else won). */
    updatedRows: 1,
    deletes: 0,
    sets: [] as Record<string, unknown>[],
    notices: [] as { userId: string; kind: string; body?: string | null }[],
    activity: [] as { action: string; metadata?: Record<string, unknown> }[],
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/lib/audit", () => ({
  recordActivity: async (_tx: unknown, entry: (typeof h.activity)[number]) => {
    h.activity.push(entry);
  },
}));
vi.mock("@/features/notifications/services/notify", () => ({
  notify: async (_tx: unknown, _tenantId: string, items: typeof h.notices) => {
    h.notices.push(...items);
    return items.map((i) => i.userId);
  },
}));
vi.mock("@/db/client", () => {
  const chain = (result: () => unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["from", "innerJoin", "leftJoin", "where"]) q[m] = () => q;
    q.limit = async () => result();
    return q;
  };
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => {
        h.sets.push(v);
        const where = {
          returning: async () => Array.from({ length: h.updatedRows }, () => ({ id: "x" })),
          then: (resolve: (v: unknown) => void) => resolve(undefined),
        };
        return { where: () => where };
      },
    }),
  };
  Object.assign(tx, { delete: () => ({ where: async () => void h.deletes++ }) });
  return {
    db: {
      select: () => chain(() => (h.request ? [h.request] : [])),
      transaction: async (fn: (t: typeof tx) => unknown) => fn(tx),
    },
  };
});

import { decideProspectException } from "../actions/decide-prospect-exception";
import { undoProspectExceptionApproval } from "../actions/undo-prospect-exception-approval";
import { exceptionOutcome } from "../components/exception-lists";
import type { ExceptionListItem } from "../queries/list-exceptions";

const CENTRO = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NORTE = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const REQUEST_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const member = (role: string, branchId: string | null) => ({
  tenantId: h.tenantId,
  userId: `u-${role}`,
  role,
  branchId,
  user: { name: `Usuario ${role}`, mustChangePassword: false },
  tenant: { settings: { timezone: "America/Mexico_City" } },
});

/** Thursday 17 Dec 2026, 14:00 in Mexico City. */
const AFTERNOON = new Date("2026-12-17T20:00:00.000Z");
/** Same day, 21:00 in Mexico City: already 18 Dec in UTC. */
const NIGHT = new Date("2026-12-18T03:00:00.000Z");
/** 17 Dec 23:59:59.999 in Mexico City (UTC−6). */
const END_OF_DAY_MX = new Date("2026-12-18T05:59:59.999Z");

const approve = { id: REQUEST_ID, decision: "approve" };
const reject = { id: REQUEST_ID, decision: "reject", reason: "Primero completa tus vencidos" };

beforeAll(() => vi.useFakeTimers({ toFake: ["Date"] }));
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  vi.setSystemTime(AFTERNOON);
  h.ctx = member("branch_manager", CENTRO);
  h.request = {
    id: REQUEST_ID,
    status: "pending",
    sellerUserId: "u-seller",
    branchId: CENTRO,
    sellerName: "Valeria Ventas",
  };
  h.updatedRows = 1;
  h.deletes = 0;
  h.sets.length = 0;
  h.notices.length = 0;
  h.activity.length = 0;
});

describe("who decides a request (51)", () => {
  it("a manager of another branch gets NOT_FOUND and nothing is written", async () => {
    h.ctx = member("branch_manager", NORTE);
    for (const input of [approve, reject]) {
      expect(await decideProspectException(input)).toMatchObject({
        status: "error",
        error: { code: "NOT_FOUND" },
      });
    }
    expect(h.sets).toHaveLength(0);
    expect(h.notices).toHaveLength(0);
  });

  it("a request of another tenant (or a made-up id) is NOT_FOUND too", async () => {
    h.request = null;
    expect(await decideProspectException(approve)).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("the seller's own branch manager, a supervisor and an admin can decide it", async () => {
    for (const ctx of [
      member("branch_manager", CENTRO),
      member("general_manager", null),
      member("admin", null),
    ]) {
      h.ctx = ctx;
      expect(await decideProspectException(approve)).toMatchObject({ status: "success" });
    }
  });

  it("a seller cannot decide requests", async () => {
    h.ctx = member("seller", CENTRO);
    expect(await decideProspectException(approve)).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });

  it("a request someone else already decided is refused, with nothing sent", async () => {
    h.request = { ...h.request, status: "approved" };
    expect(await decideProspectException(reject)).toMatchObject({
      error: { code: "BUSINESS_RULE", message: "La solicitud ya fue resuelta" },
    });
    // Two authorizers at once: the conditional update matches nothing for the second one.
    h.request = { ...h.request, status: "pending" };
    h.updatedRows = 0;
    expect(await decideProspectException(approve)).toMatchObject({
      error: { code: "BUSINESS_RULE" },
    });
    expect(h.notices).toHaveLength(0);
  });
});

describe("an approval's deadline (51)", () => {
  it("is 23:59 of today in Mexico City, not midnight UTC (18:00 there)", async () => {
    await decideProspectException(approve);
    expect(h.sets[0]).toMatchObject({ status: "approved", expiresAt: END_OF_DAY_MX });
  });

  it("is still today in Mexico when UTC already rolled over (21:00 there)", async () => {
    vi.setSystemTime(NIGHT);
    await decideProspectException(approve);
    expect(h.sets[0]).toMatchObject({ expiresAt: END_OF_DAY_MX });
  });

  it("a rejection has no deadline and carries its reason to the seller and the log (48)", async () => {
    await decideProspectException(reject);
    expect(h.sets[0]).toMatchObject({ status: "rejected", expiresAt: null });
    expect(h.notices[0]).toMatchObject({ userId: "u-seller", kind: "exception_rejected" });
    expect(h.notices[0]?.body).toContain("Primero completa tus vencidos");
    expect(h.activity[0]?.metadata).toMatchObject({ reason: "Primero completa tus vencidos" });
  });
});

describe("a request the seller no longer needs (51)", () => {
  it("is still decided normally: no overdue lookup, the seller is told the outcome", async () => {
    // The seller completed their overdue follow-ups after asking. Approving is harmless: with no
    // overdue the creation gate is open and never consumes it (see creation-gate.test.ts); the
    // approval just expires unused at 23:59.
    expect(await decideProspectException(approve)).toMatchObject({ status: "success" });
    expect(h.notices).toEqual([expect.objectContaining({ kind: "exception_approved" })]);
  });

  it("every authorizer's copy of the request notice is closed with the outcome (49)", async () => {
    await decideProspectException(reject);
    const notice = h.sets[1];
    expect(notice?.title).toBe("Valeria Ventas: solicitud rechazada");
    expect(notice?.body).toContain("Primero completa tus vencidos");
    expect(notice?.readAt).toBeDefined();
  });
});

describe("undoing an approval (U5)", () => {
  const undo = { id: REQUEST_ID };
  beforeEach(() => {
    h.request = { ...h.request, branchName: "Centro", overdue: 2, reason: "Cliente en piso" };
  });

  it("goes back to pending, takes back the seller's notice and reopens the authorizers'", async () => {
    expect(await undoProspectExceptionApproval(undo)).toMatchObject({ status: "success" });
    expect(h.sets[0]).toMatchObject({ status: "pending", decidedByUserId: null, expiresAt: null });
    expect(h.deletes).toBe(1);
    expect(h.sets[1]).toMatchObject({
      title: "Valeria Ventas solicita registrar un prospecto",
      body: "Tiene 2 seguimientos vencidos (Centro). Motivo: Cliente en piso",
      readAt: null,
    });
    expect(h.activity[0]?.action).toBe("prospect_exception.approval_undone");
  });

  it("is refused once used, expired or approved by someone else (no row matches)", async () => {
    h.updatedRows = 0;
    expect(await undoProspectExceptionApproval(undo)).toMatchObject({
      error: { code: "BUSINESS_RULE" },
    });
    expect(h.deletes).toBe(0);
    expect(h.activity).toHaveLength(0);
  });

  it("is NOT_FOUND for another branch and FORBIDDEN for a seller", async () => {
    h.ctx = member("branch_manager", NORTE);
    expect(await undoProspectExceptionApproval(undo)).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    h.ctx = member("seller", CENTRO);
    expect(await undoProspectExceptionApproval(undo)).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });
});

describe("exceptionOutcome()", () => {
  const row = {
    sellerName: "Arturo",
    decidedByName: "Rafa",
    rejectionReason: null,
    usedAt: null,
    expiresAt: END_OF_DAY_MX,
  } as ExceptionListItem;

  it("says who decided and how it ended", () => {
    const at = (r: Partial<ExceptionListItem>) => exceptionOutcome({ ...row, ...r }, AFTERNOON);
    expect(at({ status: "used", usedAt: new Date("2026-12-18T01:27:00Z") })).toMatch(
      /^Aprobada por Rafa · usada por Arturo el 1[78] dic, \d\d:27$/,
    );
    expect(at({ status: "rejected", rejectionReason: "Completa los de ayer" })).toBe(
      "Rechazada por Rafa: Completa los de ayer",
    );
    expect(at({ status: "approved" })).toContain("vigente");
    expect(at({ status: "approved", expiresAt: new Date(0) })).toContain("venció sin usarse");
  });
});
