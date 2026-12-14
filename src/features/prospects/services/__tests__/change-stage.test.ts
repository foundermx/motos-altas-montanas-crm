import { describe, expect, it, vi } from "vitest";

import type { Prospect } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { applyStageChange } from "../change-stage";

vi.mock("server-only", () => ({}));
vi.mock("@/features/catalogs/queries/get-catalog-options", () => ({
  getStageOrThrow: vi.fn(async (_ctx: unknown, id: string) => stage(id, "new", "Nuevo")),
}));

const T1 = "11111111-1111-4111-8111-111111111111";
const ctx = {
  tenantId: T1,
  userId: "u-admin",
  role: "admin",
  branchId: null,
} as unknown as TenantContext;

function stage(
  id: string,
  category: "new" | "contacted" | "converted",
  name = id,
  isActive = true,
) {
  return { id, name, color: "#000", category, sortOrder: 0, isDefault: false, isActive };
}

function prospect(overrides: Partial<Prospect> = {}): Prospect {
  return {
    id: "p1",
    tenantId: T1,
    branchId: "b1",
    assignedUserId: "u-seller",
    stageId: "s-new",
    folio: 1,
    firstName: "Ana",
    lastName: "Prueba",
    phone: null,
    phoneNormalized: null,
    email: null,
    contactMethodId: null,
    sourceId: null,
    productId: null,
    temperature: "cold",
    expectedPurchaseDate: null,
    paymentMethod: null,
    paymentInstrument: null,
    financingCompanyId: null,
    creditStatus: null,
    hasDownPayment: false,
    lostReason: null,
    lostAt: null,
    notes: null,
    lastContactAt: null,
    stageChangedAt: new Date("2026-09-01T00:00:00Z"),
    convertedAt: null,
    createdByUserId: null,
    deletedAt: null,
    deletionReason: null,
    deletionNote: null,
    deletedByUserId: null,
    createdAt: new Date("2026-09-01T00:00:00Z"),
    updatedAt: new Date("2026-09-01T00:00:00Z"),
    ...overrides,
  };
}

const READY_TO_CONVERT: Partial<Prospect> = {
  email: "ana@prueba.mx",
  productId: "m1",
  expectedPurchaseDate: "2026-12-20",
  paymentMethod: "cash",
  paymentInstrument: "cash",
  hasDownPayment: true,
};

/** Minimal transaction double capturing update payloads and audit inserts. */
function fakeTx() {
  const updates: Record<string, unknown>[] = [];
  const inserts: Record<string, unknown>[] = [];
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => ({ where: async () => void updates.push(v) }),
    }),
    insert: () => ({
      values: (v: Record<string, unknown>) => {
        inserts.push(v);
        return { returning: async () => [{ id: "audit-row" }] };
      },
    }),
  };
  return { tx: tx as never, updates, inserts };
}

describe("applyStageChange()", () => {
  it("is a no-op when the prospect is already in the stage", async () => {
    const { tx, updates, inserts } = fakeTx();
    const result = await applyStageChange(tx, ctx, prospect(), stage("s-new", "new"), {
      fromStage: stage("s-new", "new"),
    });
    expect(result.changed).toBe(false);
    expect(updates).toHaveLength(0);
    expect(inserts).toHaveLength(0);
  });

  it("rejects inactive stages", async () => {
    const { tx } = fakeTx();
    await expect(
      applyStageChange(tx, ctx, prospect(), stage("s-x", "contacted", "X", false), {
        fromStage: stage("s-new", "new"),
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" } satisfies Partial<AppError>);
  });

  it("rejects converting a lead without the sale data", async () => {
    const { tx, updates } = fakeTx();
    await expect(
      applyStageChange(tx, ctx, prospect(), stage("s-won", "converted"), {
        fromStage: stage("s-new", "new"),
      }),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE" } satisfies Partial<AppError>);
    expect(updates).toHaveLength(0);
  });

  it("sets convertedAt once when entering a converted stage and records an audit row", async () => {
    const { tx, updates, inserts } = fakeTx();
    const result = await applyStageChange(
      tx,
      ctx,
      prospect(READY_TO_CONVERT),
      stage("s-won", "converted", "Convertido"),
      {
        fromStage: stage("s-new", "new", "Nuevo"),
      },
    );
    expect(result.changed).toBe(true);
    expect(result.convertedAt).toBeInstanceOf(Date);
    expect(updates[0]).toMatchObject({ stageId: "s-won" });
    expect(inserts[0]).toMatchObject({
      tenantId: T1,
      action: "prospect.stage_changed",
      entityType: "prospect",
      entityId: "p1",
      changes: { stage: { from: "Nuevo", to: "Convertido" } },
    });
  });

  it("keeps the original convertedAt when moving between converted stages", async () => {
    const first = new Date("2026-08-01T00:00:00Z");
    const { tx } = fakeTx();
    const result = await applyStageChange(
      tx,
      ctx,
      prospect({ stageId: "s-won", convertedAt: first }),
      stage("s-won2", "converted"),
      { fromStage: stage("s-won", "converted") },
    );
    expect(result.convertedAt).toEqual(first);
  });

  it("clears convertedAt when leaving a converted stage", async () => {
    const { tx, updates } = fakeTx();
    const result = await applyStageChange(
      tx,
      ctx,
      prospect({ stageId: "s-won", convertedAt: new Date() }),
      stage("s-contacted", "contacted"),
      { fromStage: stage("s-won", "converted") },
    );
    expect(result.convertedAt).toBeNull();
    expect(updates[0]).toMatchObject({ convertedAt: null });
  });
});
