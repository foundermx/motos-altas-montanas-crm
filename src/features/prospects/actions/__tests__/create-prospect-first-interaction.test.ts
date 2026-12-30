import { beforeEach, describe, expect, it, vi } from "vitest";

import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";

/**
 * createProspect called directly (as a client skipping the form would), with the session and the
 * database replaced by doubles: a lead registered past Nuevo needs its first interaction, which is
 * saved as a real interaction and becomes the last contact.
 */
const h = vi.hoisted(() => {
  const id = (n: number) =>
    `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}${n}`;
  const stage = (sid: string, category: string, sortOrder: number) => ({
    id: sid,
    name: category,
    category,
    sortOrder,
    isActive: true,
  });
  return {
    id,
    NEW: stage(id(1), "new", 10),
    CONTACTED: stage(id(2), "contacted", 20),
    TYPE: id(3),
    OUTCOME: id(4),
    /** "No contestó": leads to Nuevo, so it is not contact. */
    NO_CONTACT: id(8),
    ctx: {
      tenantId: id(5),
      userId: "u-seller",
      role: "seller",
      branchId: "b1",
      user: { mustChangePassword: false },
      tenant: { settings: { timezone: "America/Mexico_City" } },
    },
    inserts: [] as { table: unknown; values: Record<string, unknown> }[],
    /** Name matches the user confirmed ("Es otra persona, continuar"). */
    homonyms: [] as unknown[],
    recordActivity: vi.fn(async () => undefined),
  };
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/lib/audit", () => ({ recordActivity: h.recordActivity }));
vi.mock("@/features/branches/queries/get-branches", () => ({
  getBranchOptions: async () => [{ id: "b1", name: "Centro" }],
}));
vi.mock("@/features/catalogs/queries/get-catalog-options", () => ({
  assertCatalogItem: async (_ctx: unknown, _type: string, itemId: string) => ({
    id: itemId,
    stageId: itemId === h.NO_CONTACT ? h.NEW.id : null,
  }),
  getDefaultStage: async () => h.NEW,
  getStageOrThrow: async (_ctx: unknown, sid: string) =>
    [h.NEW, h.CONTACTED].find((s) => s.id === sid) ?? Promise.reject(new Error("no stage")),
}));
vi.mock("@/features/interactions/queries/get-interaction-or-throw", () => ({
  getCatalogLabels: async () =>
    new Map([
      [h.TYPE, "Llamada"],
      [h.OUTCOME, "Contestó"],
    ]),
}));
vi.mock("@/features/products/queries/get-product-options", () => ({
  assertProductsOfTenant: async () => undefined,
}));
vi.mock("@/features/prospect-exceptions/services/creation-gate", () => ({
  getCreationGate: async () => ({ kind: "open" }),
  consumeException: async () => true,
  overdueMessage: () => "bloqueado",
}));
vi.mock("@/features/prospect-exceptions/services/blocked-assignee", () => ({
  blockedAssigneeAudit: async () => null,
}));
vi.mock("@/features/users/queries/get-assignable-users", () => ({
  assertAssignable: async (_ctx: unknown, uid: string) => ({ id: uid, name: "Vendedor" }),
}));
vi.mock("@/features/prospects/services/assert-no-duplicates", () => ({
  assertNoDuplicateProspect: async () => ({ homonyms: h.homonyms, phoneGate: { kind: "none" } }),
  homonymLabel: () => "#7 Ana Prueba",
}));
vi.mock("@/features/prospects/services/allocate-folio", () => ({
  allocateProspectFolio: async () => 7,
}));
vi.mock("@/features/prospects/services/save-product-lines", () => ({
  replaceProductLines: async () => undefined,
}));
vi.mock("@/db/client", () => {
  const tx = {
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown>) => {
        h.inserts.push({ table, values });
        return { returning: async () => [{ id: `row-${h.inserts.length}` }] };
      },
    }),
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { createProspect } from "../create-prospect";

const base = (stageId: string) => ({
  firstName: "Ana",
  phone: "2721234567",
  sourceId: h.id(6),
  products: [{ productId: h.id(7), quantity: 1 }],
  stageId,
});
const inserted = (table: unknown) => h.inserts.filter((i) => i.table === table);

beforeEach(() => {
  h.inserts.length = 0;
  h.homonyms = [];
  h.recordActivity.mockClear();
});

describe("createProspect() with an initial stage past Nuevo", () => {
  it("refuses a first interaction without contact (outcome → Nuevo, e.g. No contestó) (45)", async () => {
    const r = await createProspect({
      ...base(h.CONTACTED.id),
      firstInteractionTypeId: h.TYPE,
      firstInteractionOutcomeId: h.NO_CONTACT,
    });
    expect(r).toMatchObject({
      status: "error",
      error: {
        code: "VALIDATION",
        fieldErrors: { firstInteractionOutcomeId: [expect.stringMatching(/no hubo contacto/)] },
      },
    });
    expect(h.inserts).toEqual([]);
  });

  it("refuses Contactado without the first interaction, naming both fields", async () => {
    const r = await createProspect(base(h.CONTACTED.id));
    expect(r).toMatchObject({
      status: "error",
      error: {
        code: "VALIDATION",
        fieldErrors: {
          firstInteractionTypeId: ["Tipo de la primera interacción es requerido"],
          firstInteractionOutcomeId: ["Resultado de la primera interacción es requerido"],
        },
      },
    });
    expect(h.inserts).toEqual([]);
  });

  it("saves the first interaction, which is the lead's last contact", async () => {
    const r = await createProspect({
      ...base(h.CONTACTED.id),
      firstInteractionTypeId: h.TYPE,
      firstInteractionOutcomeId: h.OUTCOME,
    });
    expect(r).toMatchObject({ status: "success" });
    const [lead] = inserted(prospects);
    const [first] = inserted(interactions);
    expect(first?.values).toMatchObject({
      prospectId: "row-1",
      userId: "u-seller",
      typeId: h.TYPE,
      outcomeId: h.OUTCOME,
    });
    expect(lead?.values.lastContactAt).toBeInstanceOf(Date);
    expect(first?.values.occurredAt).toEqual(lead?.values.lastContactAt);
    expect(h.recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "interaction.created",
        metadata: expect.objectContaining({ typeLabel: "Llamada", outcomeLabel: "Contestó" }),
      }),
    );
  });

  it("a lead registered in Nuevo needs no interaction and has no last contact", async () => {
    const r = await createProspect(base(h.NEW.id));
    expect(r).toMatchObject({ status: "success" });
    expect(inserted(interactions)).toEqual([]);
    expect(inserted(prospects)[0]?.values.lastContactAt).toBeNull();
  });
});

describe("createProspect() with a confirmed homonym (44)", () => {
  it("records in the alta entry which lead had the same name (the actor confirmed it)", async () => {
    h.homonyms = [{ folio: 7 }];
    const r = await createProspect({ ...base(h.NEW.id), confirmDuplicateName: true });
    expect(r).toMatchObject({ status: "success" });
    expect(h.recordActivity).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "prospect.created",
        actorUserId: "u-seller",
        changes: expect.objectContaining({ homonymOf: { from: null, to: "#7 Ana Prueba" } }),
      }),
    );
  });
});
