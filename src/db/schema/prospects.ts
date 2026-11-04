import {
  boolean,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  primaryKey,
  pgTable,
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

/** Interest level, maintained by the seller (rules in `features/prospects/services/temperature.ts`). */
export const leadTemperatureEnum = pgEnum("lead_temperature", ["cold", "warm", "hot"]);
export const paymentMethodEnum = pgEnum("payment_method", ["financed", "cash"]);
/** How the customer pays: financed ⇒ always card; cash ⇒ card or cash. */
export const paymentInstrumentEnum = pgEnum("payment_instrument", ["card", "cash"]);
export const creditStatusEnum = pgEnum("credit_status", ["pending", "approved", "rejected"]);
/** Why a prospect was soft-deleted: by a manager or by the inactivity job. */
export const prospectDeletionReasonEnum = pgEnum("prospect_deletion_reason", [
  "manual",
  "inactivity",
]);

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
    /** Consecutive number per tenant ("lead #25"), assigned from `tenants.lastProspectFolio`. */
    folio: integer().notNull(),

    // Contact information
    firstName: varchar({ length: 80 }).notNull(),
    lastName: varchar({ length: 80 }),
    phone: varchar({ length: 30 }),
    /** Digits-only phone (`normalizePhone`) used for the tenant-wide duplicate check. */
    phoneNormalized: varchar({ length: 20 }),
    email: varchar({ length: 160 }),
    contactMethodId: uuid(),

    // Commercial information
    sourceId: uuid(),
    /**
     * Principal product of interest (first line of `prospect_products`; required by the app,
     * nullable only for legacy rows). Lists, pipeline, filters and CSV read it directly.
     */
    productId: uuid(),
    temperature: leadTemperatureEnum().notNull().default("cold"),
    expectedPurchaseDate: date({ mode: "string" }),
    paymentMethod: paymentMethodEnum(),
    /** Card or cash (`commercialColumns`: forced to card when financed, null without a method). */
    paymentInstrument: paymentInstrumentEnum(),
    financingCompanyId: uuid(),
    creditStatus: creditStatusEnum(),
    /** Down payment / reservation already made (one of the ways to qualify as "hot"). */
    hasDownPayment: boolean().notNull().default(false),
    /** Mandatory free-text reason written by the seller when cancelling (lost) the lead. */
    lostReason: text(),
    lostAt: tz(),
    notes: text(),

    // Relevant dates
    lastContactAt: tz(),
    stageChangedAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
    convertedAt: tz(),

    createdByUserId: text().references(() => users.id, { onDelete: "set null" }),
    /** Soft delete. Every query must filter `deletedAt IS NULL` unless explicitly auditing. */
    deletedAt: tz(),
    deletionReason: prospectDeletionReasonEnum(),
    /** Written by whoever deleted it manually; null for the inactivity job. */
    deletionNote: text(),
    deletedByUserId: text().references(() => users.id, { onDelete: "set null" }),
    ...timestamps,
  },
  (t) => [
    unique("prospects_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("prospects_tenant_id_folio_unique").on(t.tenantId, t.folio),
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
    foreignKey({
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
      name: "prospects_tenant_product_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.financingCompanyId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "prospects_tenant_financing_company_fk",
    }).onDelete("restrict"),
    index("prospects_tenant_branch_idx").on(t.tenantId, t.branchId),
    index("prospects_tenant_assigned_user_idx").on(t.tenantId, t.assignedUserId),
    index("prospects_tenant_stage_idx").on(t.tenantId, t.stageId),
    index("prospects_tenant_created_at_idx").on(t.tenantId, t.createdAt),
    index("prospects_tenant_deleted_at_idx").on(t.tenantId, t.deletedAt),
    index("prospects_tenant_phone_normalized_idx").on(t.tenantId, t.phoneNormalized),
    index("prospects_tenant_product_idx").on(t.tenantId, t.productId),
    index("prospects_tenant_email_idx").on(t.tenantId, t.email),
  ],
);

/**
 * Every moto of a prospect with its quantity. Exactly one line with quantity 1 unless the purchase
 * is cash (fleet / several models): financed multi-unit leads are treated as fraud
 * (`features/prospects/services/product-lines.ts`). Position 0 mirrors `prospects.product_id`.
 */
export const prospectProducts = pgTable(
  "prospect_products",
  {
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    prospectId: uuid().notNull(),
    productId: uuid().notNull(),
    quantity: integer().notNull().default(1),
    position: integer().notNull().default(0),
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
export type LeadTemperature = (typeof leadTemperatureEnum.enumValues)[number];
export type PaymentMethod = (typeof paymentMethodEnum.enumValues)[number];
export type PaymentInstrument = (typeof paymentInstrumentEnum.enumValues)[number];
export type CreditStatus = (typeof creditStatusEnum.enumValues)[number];
export type ProspectProduct = typeof prospectProducts.$inferSelect;
export type ProspectDeletionReason = (typeof prospectDeletionReasonEnum.enumValues)[number];
