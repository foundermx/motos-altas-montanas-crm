import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Calls the follow-up Server Actions directly (as a client skipping the UI would), with the
 * session and the database replaced by doubles: a due date in the past must be refused on the
 * server, while overdue follow-ups that already exist can still be edited and completed.
 */
const h = vi.hoisted(() => {
  const tenantId = "11111111-1111-4111-8111-111111111111";
  return {
    ctx: {
      tenantId,
      userId: "u-seller",
      role: "seller",
      branchId: "b1",
      user: { mustChangePassword: false },
      tenant: { settings: { timezone: "America/Mexico_City" } },
    },
    prospect: {
      id: "22222222-2222-4222-8222-222222222222",
      tenantId,
      branchId: "b1",
      assignedUserId: "u-seller",
      firstName: "Ana",
      lastName: "Prueba",
      deletedAt: null,
    },
    stage: { category: "contacted", name: "Contactado" },
    followUp: {} as Record<string, unknown>,
    inserts: [] as { table: unknown; values: Record<string, unknown> }[],
  };
});
/** An interaction type of the tenant (completing logs an interaction, 47). */
const TYPE = "44444444-4444-4444-8444-444444444444";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/features/prospects/queries/get-prospect-or-throw", () => ({
  getProspectOrThrow: async () => h.prospect,
}));
vi.mock("@/features/follow-ups/queries/get-follow-up-or-throw", () => ({
  getFollowUpOrThrow: async () => ({ followUp: h.followUp, prospect: h.prospect }),
}));
vi.mock("@/features/users/queries/get-assignable-users", () => ({
  assertAssignable: async (_ctx: unknown, id: string) => ({ id, name: "Vendedor" }),
}));
vi.mock("@/features/catalogs/queries/get-stage-or-throw", () => ({
  getStageRowOrThrow: async () => h.stage,
}));
vi.mock("@/features/catalogs/queries/get-catalog-options", () => ({
  assertCatalogItem: async () => undefined,
}));
vi.mock("@/lib/audit", () => ({
  recordActivity: async () => undefined,
  diffChanges: () => ({ x: 1 }),
}));
vi.mock("@/features/interactions/queries/get-interaction-or-throw", () => ({
  getCatalogLabels: async () => new Map([[TYPE, "Llamada"]]),
}));
vi.mock("@/features/follow-ups/services/revalidate", () => ({ revalidateFollowUpPaths: () => {} }));
vi.mock("@/db/client", () => {
  const returning = async () => [{ id: "fu-1" }];
  const tx = {
    insert: (table: unknown) => ({
      values: (v: Record<string, unknown>) => {
        h.inserts.push({ table, values: v });
        return { returning };
      },
    }),
    update: () => ({ set: () => ({ where: () => ({ returning }) }) }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { completeFollowUp } from "../complete-follow-up";
import { createFollowUp } from "../create-follow-up";
import { updateFollowUp } from "../update-follow-up";

/** Wednesday 16 Dec 2026, 12:00 in Mexico City. */
const NOW = new Date("2026-12-16T18:00:00.000Z");
const YESTERDAY = "2026-12-15T18:00:00.000Z";
const TOMORROW = "2026-12-17T16:00:00.000Z";

beforeAll(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  h.inserts.length = 0;
  h.stage = { category: "contacted", name: "Contactado" };
  h.followUp = {
    id: "33333333-3333-4333-8333-333333333333",
    tenantId: h.ctx.tenantId,
    prospectId: h.prospect.id,
    assignedUserId: "u-seller",
    title: "Llamar",
    typeId: null,
    status: "pending",
    dueAt: new Date(TOMORROW),
    notes: null,
    overdueRescheduleCount: 0,
  };
});

const pastField = {
  status: "error",
  error: { code: "VALIDATION", fieldErrors: { dueAt: [expect.stringMatching(/ya pas/)] } },
};

describe("createFollowUp() due date", () => {
  const base = { prospectId: h.prospect.id, title: "Llamar" };

  it("refuses yesterday, with the message on the date field", async () => {
    expect(await createFollowUp({ ...base, dueAt: YESTERDAY })).toMatchObject(pastField);
  });

  it("refuses an earlier time today", async () => {
    expect(await createFollowUp({ ...base, dueAt: "2026-12-16T17:00:00.000Z" })).toMatchObject(
      pastField,
    );
  });

  it("accepts tomorrow and the current minute", async () => {
    expect(await createFollowUp({ ...base, dueAt: TOMORROW })).toMatchObject({ status: "success" });
    expect(await createFollowUp({ ...base, dueAt: "2026-12-16T18:00:00.000Z" })).toMatchObject({
      status: "success",
    });
  });
});

describe("createFollowUp() on a closed lead (50)", () => {
  it("refuses a new follow-up on a sale or a lost lead, even by a direct call", async () => {
    for (const stage of [
      { category: "converted", name: "Convertido" },
      { category: "not_interested", name: "No interesado" },
    ]) {
      h.stage = stage;
      expect(
        await createFollowUp({
          prospectId: h.prospect.id,
          title: "Entregar moto",
          dueAt: TOMORROW,
        }),
      ).toMatchObject({
        status: "error",
        error: { code: "BUSINESS_RULE", message: expect.stringContaining(stage.name) },
      });
    }
    expect(h.inserts).toHaveLength(0);
  });
});

describe("updateFollowUp() due date", () => {
  it("refuses moving a pending follow-up into the past", async () => {
    expect(await updateFollowUp({ id: h.followUp.id, dueAt: YESTERDAY })).toMatchObject(pastField);
  });

  it("still edits an overdue follow-up whose date does not change", async () => {
    h.followUp.dueAt = new Date(YESTERDAY);
    expect(
      await updateFollowUp({ id: h.followUp.id, title: "Llamar otra vez", dueAt: YESTERDAY }),
    ).toMatchObject({ status: "success" });
  });
});

describe("completeFollowUp() needs a note of how it went", () => {
  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["one letter", "a"],
    ["short once trimmed", "   ok bien    "],
  ])("refuses a %s note", async (_case, notes) => {
    h.followUp.dueAt = new Date(TOMORROW);
    const r = await completeFollowUp({ id: h.followUp.id, notes });
    expect(r).toMatchObject({
      status: "error",
      error: {
        code: "VALIDATION",
        fieldErrors: { notes: ["Escribe cómo fue (mínimo 10 caracteres)"] },
      },
    });
  });

  it("completes it with a note of 10 characters or more", async () => {
    h.followUp.dueAt = new Date(TOMORROW);
    expect(
      await completeFollowUp({
        id: h.followUp.id,
        notes: "Quiere la cotización de contado",
        typeId: TYPE,
      }),
    ).toMatchObject({ status: "success" });
  });
});

describe("completeFollowUp() logs an interaction (47)", () => {
  it("asks for the type when the follow-up has none", async () => {
    const r = await completeFollowUp({ id: h.followUp.id, notes: "Le llamé, quiere cotización" });
    expect(r).toMatchObject({
      status: "error",
      error: { code: "VALIDATION", fieldErrors: { typeId: ["Elige el tipo de interacción"] } },
    });
    expect(h.inserts).toHaveLength(0);
  });

  it("uses the follow-up's own type and the completion note", async () => {
    h.followUp.typeId = TYPE;
    const r = await completeFollowUp({ id: h.followUp.id, notes: "Le llamé, quiere cotización" });
    expect(r).toMatchObject({ status: "success" });
    expect(h.inserts[0]?.values).toMatchObject({
      typeId: TYPE,
      userId: "u-seller",
      notes: "Llamar: Le llamé, quiere cotización",
    });
  });
});

describe("completeFollowUp() on an overdue follow-up", () => {
  it("still completes it with a note", async () => {
    h.followUp.dueAt = new Date(YESTERDAY);
    expect(
      await completeFollowUp({
        id: h.followUp.id,
        notes: "Le llamé, quiere cotización",
        typeId: TYPE,
      }),
    ).toMatchObject({ status: "success" });
  });
});
