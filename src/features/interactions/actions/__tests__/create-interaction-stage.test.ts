import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * createInteraction with "Mover a <etapa>": the outcome's stage ("Lleva a la etapa") is applied in
 * the same transaction through `applyStageChange`, and only when that outcome offers it.
 */
const h = vi.hoisted(() => {
  const id = (n: number) =>
    `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}`;
  const stage = (sid: string, category: string, sortOrder: number) => ({
    id: sid,
    name: category,
    color: "#000",
    category,
    sortOrder,
    isDefault: false,
    isActive: true,
  });
  const S = {
    NEW: stage(id(1), "new", 10),
    CONTACTED: stage(id(9), "contacted", 20),
    INTERESTED: stage(id(2), "interested", 30),
    FOLLOW_UP: stage(id(3), "follow_up", 40),
  };
  return {
    id,
    S,
    TYPE: id(4),
    OUTCOME_INTERESTED: id(5),
    OUTCOME_PLAIN: id(6),
    ctx: {
      tenantId: id(7),
      userId: "u-seller",
      role: "seller",
      branchId: "b1",
      user: { mustChangePassword: false },
      tenant: { settings: { timezone: "America/Mexico_City" } },
    },
    prospect: {
      id: id(8),
      // 17 dic 2026, 14:00 in Mexico City.
      createdAt: new Date("2026-12-17T20:00:00.000Z"),
      stageId: id(1),
      branchId: "b1",
      assignedUserId: "u-seller",
      firstName: "Ana",
      lastName: null,
    },
    applyStageChange: vi.fn(async () => ({ changed: true, convertedAt: null })),
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/features/prospects/queries/get-prospect-or-throw", () => ({
  getProspectOrThrow: async () => h.prospect,
}));
vi.mock("@/features/prospects/services/change-stage", () => ({
  applyStageChange: h.applyStageChange,
}));
vi.mock("@/features/catalogs/queries/get-catalog-options", () => ({
  assertCatalogItem: async (_ctx: unknown, _type: string, itemId: string) => ({
    id: itemId,
    stageId: itemId === h.OUTCOME_INTERESTED ? h.S.INTERESTED.id : null,
  }),
  getStageOrThrow: async (_ctx: unknown, sid: string) =>
    Object.values(h.S).find((s) => s.id === sid) ?? Promise.reject(new Error("no stage")),
}));
vi.mock("@/features/interactions/queries/get-interaction-or-throw", () => ({
  getCatalogLabels: async () => new Map(),
}));
vi.mock("@/lib/audit", () => ({ recordActivity: async () => undefined }));
vi.mock("@/db/client", () => {
  const tx = {
    insert: () => ({ values: () => ({ returning: async () => [{ id: "i-1" }] }) }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { createInteraction } from "../create-interaction";

const base = () => ({
  prospectId: h.prospect.id,
  typeId: h.TYPE,
  occurredAt: new Date().toISOString(),
});

beforeEach(() => {
  h.applyStageChange.mockClear();
  h.prospect.stageId = h.S.NEW.id;
});

describe("createInteraction() date range (38)", () => {
  it("refuses a date before the prospect's alta day and names the allowed range", async () => {
    const r = await createInteraction({ ...base(), occurredAt: "2025-01-01T16:00:00.000Z" });
    expect(r).toMatchObject({
      status: "error",
      error: {
        code: "VALIDATION",
        fieldErrors: { occurredAt: [expect.stringMatching(/entre el 17\/12\/2026 .* y ahora/)] },
      },
    });
  });

  it("accepts the alta day itself, even before the alta hour (Mexico calendar)", async () => {
    // 17 dic 2026 08:00 in Mexico City = 14:00 UTC.
    const r = await createInteraction({ ...base(), occurredAt: "2026-12-17T14:00:00.000Z" });
    expect(r).toMatchObject({ status: "success" });
  });
});

describe("createInteraction() moving the stage the outcome leads to", () => {
  it("moves the lead in the same transaction when the box stays checked", async () => {
    const r = await createInteraction({
      ...base(),
      outcomeId: h.OUTCOME_INTERESTED,
      stageId: h.S.INTERESTED.id,
    });
    expect(r).toMatchObject({ status: "success" });
    expect(h.applyStageChange).toHaveBeenCalledWith(
      expect.anything(),
      h.ctx,
      h.prospect,
      h.S.INTERESTED,
      { fromStage: h.S.NEW, lostReason: null },
    );
  });

  it("an Interesado outcome from Contactado lands in Interesado too", async () => {
    h.prospect.stageId = h.S.CONTACTED.id;
    const r = await createInteraction({
      ...base(),
      outcomeId: h.OUTCOME_INTERESTED,
      stageId: h.S.INTERESTED.id,
    });
    expect(r).toMatchObject({ status: "success" });
    expect(h.applyStageChange).toHaveBeenCalledWith(
      expect.anything(),
      h.ctx,
      h.prospect,
      h.S.INTERESTED,
      { fromStage: h.S.CONTACTED, lostReason: null },
    );
  });

  it("only logs the interaction when the box is unchecked", async () => {
    const r = await createInteraction({ ...base(), outcomeId: h.OUTCOME_INTERESTED });
    expect(r).toMatchObject({ status: "success" });
    expect(h.applyStageChange).not.toHaveBeenCalled();
  });

  it("refuses a stage the outcome does not lead to", async () => {
    const r = await createInteraction({
      ...base(),
      outcomeId: h.OUTCOME_PLAIN,
      stageId: h.S.FOLLOW_UP.id,
    });
    expect(r).toMatchObject({ status: "error", error: { code: "VALIDATION" } });
    expect(h.applyStageChange).not.toHaveBeenCalled();
  });

  it("refuses moving a lead backwards", async () => {
    h.prospect.stageId = h.S.FOLLOW_UP.id;
    const r = await createInteraction({
      ...base(),
      outcomeId: h.OUTCOME_INTERESTED,
      stageId: h.S.INTERESTED.id,
    });
    expect(r).toMatchObject({ status: "error", error: { code: "BUSINESS_RULE" } });
    expect(h.applyStageChange).not.toHaveBeenCalled();
  });
});
