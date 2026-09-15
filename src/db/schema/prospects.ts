import {
  boolean,
  foreignKey,
  index,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { branches } from "./branches";
import { catalogItems, pipelineStages } from "./catalogs";
import { memberships } from "./memberships";
import { products } from "./products";
import { tenants } from "./tenants";

/**
 * Prospects (M04). Every prospect belongs to exactly one tenant and one branch and may be
 * assigned to a seller. All composite foreign keys reference `(tenant_id, …)` targets so a
 * row can never point at a branch/stage/catalog/member of another tenant, even via raw SQL.
 *
 * Composite FKs use ON DELETE RESTRICT on purpose: Postgres `SET NULL` on a composite key
 * would null `tenant_id` too. Referenced config rows are deactivated, never deleted.
 */
export const prospects = pgTable(
  "prospects",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    branchId: uuid().notNull(),
    /** Seller responsible for the prospect. Must be an active member of the same tenant. */
    assignedUserId: text(),
    stageId: uuid().notNull(),

    // Contact information
    firstName: varchar({ length: 80 }).notNull(),
    lastName: varchar({ length: 80 }),
    phone: varchar({ length: 30 }),
    email: varchar({ length: 160 }),
    contactMethodId: uuid(),

    // Commercial information
    sourceId: uuid(),
    notes: text(),

    // Relevant dates
    lastContactAt: tz(),
    stageChangedAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    convertedAt: tz(),

    createdByUserId: text().references(() => users.id, { onDelete: "set null" }),
    /** Soft delete. Every query must filter `deletedAt IS NULL` unless explicitly auditing. */
    deletedAt: tz(),
    ...timestamps,
  },
  (t) => [
    unique("prospects_tenant_id_id_unique").on(t.tenantId, t.id),
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "prospects_tenant_branch_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.assignedUserId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "prospects_tenant_assigned_member_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.stageId],
      foreignColumns: [pipelineStages.tenantId, pipelineStages.id],
      name: "prospects_tenant_stage_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.contactMethodId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "prospects_tenant_contact_method_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.sourceId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "prospects_tenant_source_fk",
    }).onDelete("restrict"),
    index("prospects_tenant_branch_idx").on(t.tenantId, t.branchId),
    index("prospects_tenant_assigned_user_idx").on(t.tenantId, t.assignedUserId),
    index("prospects_tenant_stage_idx").on(t.tenantId, t.stageId),
    index("prospects_tenant_created_at_idx").on(t.tenantId, t.createdAt),
    index("prospects_tenant_deleted_at_idx").on(t.tenantId, t.deletedAt),
    index("prospects_tenant_phone_idx").on(t.tenantId, t.phone),
    index("prospects_tenant_email_idx").on(t.tenantId, t.email),
  ],
);

/** Products a prospect is interested in (M04/M05). */
export const prospectProducts = pgTable(
  "prospect_products",
  {
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    prospectId: uuid().notNull(),
    productId: uuid().notNull(),
    isPrimary: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.prospectId, t.productId] }),
    foreignKey({
      columns: [t.tenantId, t.prospectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "prospect_products_tenant_prospect_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
      name: "prospect_products_tenant_product_fk",
    }).onDelete("restrict"),
    index("prospect_products_tenant_product_idx").on(t.tenantId, t.productId),
  ],
);

export type Prospect = typeof prospects.$inferSelect;
export type NewProspect = typeof prospects.$inferInsert;
export type ProspectProduct = typeof prospectProducts.$inferSelect;
