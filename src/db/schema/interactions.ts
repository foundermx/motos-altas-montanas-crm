import { foreignKey, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { users } from "./auth";
import { catalogItems } from "./catalogs";
import { memberships } from "./memberships";
import { prospects } from "./prospects";
import { tenants } from "./tenants";

/** Interaction history per prospect (M04B): llamada / mensaje / visita, etc. */
export const interactions = pgTable(
  "interactions",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    prospectId: uuid().notNull(),
    /** User who performed the interaction. Must be a member of the tenant. */
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    typeId: uuid().notNull(),
    outcomeId: uuid(),
    occurredAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    notes: text(),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    /** Soft delete by a manager (`interactions:delete`): the row stays, hidden from the app. */
    deletedAt: timestamp({ withTimezone: true, mode: "date" }),
    deletedByUserId: text(),
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.prospectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "interactions_tenant_prospect_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.userId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "interactions_tenant_member_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.typeId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "interactions_tenant_type_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.deletedByUserId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "interactions_tenant_deleted_by_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.outcomeId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "interactions_tenant_outcome_fk",
    }).onDelete("restrict"),
    index("interactions_tenant_prospect_occurred_idx").on(t.tenantId, t.prospectId, t.occurredAt),
    index("interactions_tenant_user_idx").on(t.tenantId, t.userId),
    index("interactions_tenant_occurred_idx").on(t.tenantId, t.occurredAt),
  ],
);

export type Interaction = typeof interactions.$inferSelect;
