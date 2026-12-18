import { describe, expect, it, vi } from "vitest";

import type { Prospect } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { applyStageChange } from "../change-stage";
import { CONVERT_NEEDS_SELLER } from "../convert-rules";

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
  category: "new" | "contacted" | "interested" | "converted",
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

/** What a lead needs to become a sale (`convert-rules.ts`). */
const SALE: Partial<Prospect> = { hasDownPayment: true, paymentInstrument: "cash" };

/** Minimal transaction double capturing update payloads and audit inserts. */
function fakeTx({
  interactions = 1,
  pendingFollowUps = [] as { id: string; title: string }[],
}: { interactions?: number; pendingFollowUps?: { id: string; title: string }[] } = {}) {
  const updates: Record<string, unknown>[] = [];
  const inserts: Record<string, unknown>[] = [];
  const tx = {
    // The count of interactions with contact read before a lead moves past Nuevo.
    select: () => {
      const query = { leftJoin: () => query, where: async () => [{ total: interactions }] };
      return { from: () => query };
    },
    update: () => ({
      set: (v: Record<string, unknown>) => ({
        where: () => {
          updates.push(v);
          // Awaited directly (prospect row) or with .returning() (pending follow-ups cancelled).
          return Object.assign(Promise.resolve(), { returning: async () => pendingFollowUps });
        },
      }),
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

  it("rejects converting a lead without down payment or forma de pago", async () => {
    const { tx, updates } = fakeTx();
    for (const missing of [{ hasDownPayment: false }, { paymentInstrument: null }]) {
      await expect(
        applyStageChange(tx, ctx, prospect({ ...SALE, ...missing }), stage("s-won", "converted"), {
          fromStage: stage("s-new", "new"),
        }),
      ).rejects.toMatchObject({ code: "BUSINESS_RULE" } satisfies Partial<AppError>);
    }
    expect(updates).toHaveLength(0);
  });

  it("refuses to convert a lead without a seller: the sale would be credited to nobody", async () => {
    const { tx, updates } = fakeTx();
    await expect(
      applyStageChange(
        tx,
        ctx,
        prospect({ ...SALE, assignedUserId: null, stageId: "s-int" }),
        stage("s-won", "converted"),
        { fromStage: stage("s-int", "interested") },
      ),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE", message: CONVERT_NEEDS_SELLER });
    expect(updates).toHaveLength(0);
  });

  it("refuses to take a lead out of Nuevo without an interaction with contact", async () => {
    const { tx, updates } = fakeTx({ interactions: 0 });
    await expect(
      applyStageChange(tx, ctx, prospect(), stage("s-contacted", "contacted"), {
        fromStage: stage("s-new", "new"),
      }),
    ).rejects.toMatchObject({
      code: "BUSINESS_RULE",
      message: expect.stringMatching(/interacción/),
    });
    expect(updates).toHaveLength(0);
  });

  it("lets a lead leave Nuevo once it has an interaction with contact", async () => {
    await expect(
      applyStageChange(fakeTx({ interactions: 1 }).tx, ctx, prospect(), stage("s-c", "contacted"), {
        fromStage: stage("s-new", "new"),
      }),
    ).resolves.toMatchObject({ changed: true });
  });

  it("any later move forward needs it too: Contactado with 0 interactions cannot reach Interesado (35)", async () => {
    await expect(
      applyStageChange(
        fakeTx({ interactions: 0 }).tx,
        ctx,
        prospect({ stageId: "s-c" }),
        stage("s-i", "interested"),
        { fromStage: stage("s-c", "contacted") },
      ),
    ).rejects.toMatchObject({ code: "BUSINESS_RULE", message: expect.stringMatching(/contacto/) });
  });

  it("a contacted lead goes back to Nuevo only with a written reason (40)", async () => {
    const back = (interactions: number, note?: string) =>
      applyStageChange(
        fakeTx({ interactions }).tx,
        ctx,
        prospect({ stageId: "s-i" }),
        stage("s-new", "new"),
        { fromStage: stage("s-i", "interested"), note },
      );
    await expect(back(1)).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { note: [expect.stringMatching(/regresa a Nuevo/)] },
    });
    await expect(back(1, "corto")).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(back(1, "se registró en el prospecto equivocado")).resolves.toMatchObject({
      changed: true,
    });
    // Without any contact it was never really out of Nuevo: no reason asked.
    await expect(back(0)).resolves.toMatchObject({ changed: true });
  });

  it("cancelling a lead without contact is still allowed (with its reason)", async () => {
    await expect(
      applyStageChange(
        fakeTx({ interactions: 0 }).tx,
        ctx,
        prospect({ stageId: "s-c" }),
        { ...stage("s-lost", "contacted"), category: "not_interested" },
        { fromStage: stage("s-c", "contacted"), lostReason: "ya compró en otra agencia" },
      ),
    ).resolves.toMatchObject({ changed: true });
  });

  it("still explains a missing down payment first when a new lead goes straight to a sale", async () => {
    await expect(
      applyStageChange(
        fakeTx({ interactions: 0 }).tx,
        ctx,
        prospect(),
        stage("s-won", "converted"),
        {
          fromStage: stage("s-new", "new"),
        },
      ),
    ).rejects.toMatchObject({ message: expect.not.stringMatching(/interacción/) });
  });

  it("only managers and admins take a lead out of Convertido", async () => {
    const won = prospect({ ...SALE, stageId: "s-won", convertedAt: new Date() });
    const move = (role: string) =>
      applyStageChange(
        fakeTx().tx,
        { ...ctx, role } as TenantContext,
        won,
        stage("s-c", "contacted"),
        {
          fromStage: stage("s-won", "converted"),
        },
      );
    await expect(move("seller")).rejects.toMatchObject({
      code: "FORBIDDEN",
    } satisfies Partial<AppError>);
    await expect(move("branch_manager")).resolves.toMatchObject({ changed: true });
  });

  it("cancels the pending follow-ups when the lead becomes a sale or not interested", async () => {
    for (const to of [
      stage("s-won", "converted", "Convertido"),
      stage("s-lost", "not_interested" as never, "No interesado"),
    ]) {
      const { tx, updates, inserts } = fakeTx({
        pendingFollowUps: [{ id: "f1", title: "Llamar" }],
      });
      await applyStageChange(tx, ctx, prospect({ ...SALE, assignedUserId: "u-admin" }), to, {
        fromStage: stage("s-int", "interested"),
        lostReason: "Compró en otra agencia",
      });
      expect(updates).toContainEqual(expect.objectContaining({ status: "cancelled" }));
      expect(inserts).toContainEqual(
        expect.objectContaining({ action: "follow_up.cancelled", entityId: "f1" }),
      );
    }
  });

  it("leaves pending follow-ups alone on any other move", async () => {
    const { tx, updates } = fakeTx({ pendingFollowUps: [{ id: "f1", title: "Llamar" }] });
    await applyStageChange(tx, ctx, prospect(), stage("s-int", "interested"), {
      fromStage: stage("s-c", "contacted"),
    });
    expect(updates).not.toContainEqual(expect.objectContaining({ status: "cancelled" }));
  });

  it("sets convertedAt once when entering a converted stage and records an audit row", async () => {
    const { tx, updates, inserts } = fakeTx();
    const result = await applyStageChange(
      tx,
      ctx,
      prospect(SALE),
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
