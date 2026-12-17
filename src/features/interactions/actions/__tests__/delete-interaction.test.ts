import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * deleteInteraction called directly (a seller skipping the UI): FORBIDDEN for sellers; for managers
 * the row is only marked (deletedAt + deletedByUserId), never removed.
 */
const h = vi.hoisted(() => ({
  ctx: {
    tenantId: "11111111-1111-4111-8111-111111111111",
    userId: "u-seller",
    role: "seller",
    branchId: "b1",
    user: { mustChangePassword: false },
    tenant: { settings: {} },
  },
  interaction: {
    id: "22222222-2222-4222-8222-222222222222",
    userId: "u-seller",
    typeId: "33333333-3333-4333-8333-333333333333",
    occurredAt: new Date("2026-12-10T16:00:00.000Z"),
  },
  updates: [] as Record<string, unknown>[],
  deletes: 0,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/tenant/get-tenant-context", () => ({ requireTenantContext: async () => h.ctx }));
vi.mock("@/features/interactions/queries/get-interaction-or-throw", () => ({
  getInteractionOrThrow: async () => ({
    interaction: h.interaction,
    prospect: { id: "p1", branchId: "b1", firstName: "Ana", lastName: null },
  }),
  getCatalogLabels: async () => new Map(),
}));
vi.mock("@/lib/audit", () => ({ recordActivity: async () => undefined }));
vi.mock("@/db/client", () => {
  const tx = {
    update: () => ({
      set: (v: Record<string, unknown>) => {
        h.updates.push(v);
        return { where: () => ({ returning: async () => [{ id: h.interaction.id }] }) };
      },
    }),
    delete: () => {
      h.deletes++;
      return { where: async () => undefined };
    },
  };
  return { db: { transaction: async (fn: (t: typeof tx) => unknown) => fn(tx) } };
});

import { deleteInteraction } from "../delete-interaction";

beforeEach(() => {
  h.updates = [];
  h.deletes = 0;
});

describe("deleteInteraction()", () => {
  it("answers FORBIDDEN to a seller, even for their own interaction, and writes nothing", async () => {
    h.ctx.role = "seller";
    h.ctx.userId = "u-seller";
    const r = await deleteInteraction({ id: h.interaction.id });
    expect(r).toMatchObject({ status: "error", error: { code: "FORBIDDEN" } });
    expect(h.updates).toHaveLength(0);
    expect(h.deletes).toBe(0);
  });

  it("marks it deleted (when and by whom) for a manager, without removing the row", async () => {
    h.ctx.role = "branch_manager";
    h.ctx.userId = "u-manager";
    const r = await deleteInteraction({ id: h.interaction.id });
    expect(r).toMatchObject({ status: "success" });
    expect(h.updates[0]).toMatchObject({
      deletedAt: expect.any(Date),
      deletedByUserId: "u-manager",
    });
    expect(h.deletes).toBe(0);
  });

  it("recomputes the lead's last contact from what is left; its last activity does not move", async () => {
    h.ctx.role = "branch_manager";
    h.ctx.userId = "u-manager";
    await deleteInteraction({ id: h.interaction.id });
    const lead = h.updates[1]!;
    const dialect = new PgDialect();
    const contact = dialect.sqlToQuery(lead.lastContactAt as SQL);
    // Latest remaining interaction (the deleted one excluded) or completed follow-up; null if none.
    expect(contact.sql).toMatch(/^greatest\(/);
    expect(contact.sql).toMatch(/"interactions"."deletedAt" is null/);
    expect(contact.sql).toMatch(/"follow_ups"."status" = 'completed'/);
    expect(contact.params).toEqual([h.ctx.tenantId, "p1", h.ctx.tenantId, "p1"]);
    expect(dialect.sqlToQuery(lead.updatedAt as SQL).sql).toBe('"prospects"."updatedAt"');
  });
});
