import {
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { branches } from "./branches";
import { memberships } from "./memberships";
import { prospects } from "./prospects";
import { tenants } from "./tenants";

export const prospectExceptionStatusEnum = pgEnum("prospect_exception_status", [
  "pending",
  "approved",
  "rejected",
  "used",
]);

/**
 * A seller blocked by overdue follow-ups asks for permission to register ONE prospect; an
 * authorizer (`prospects:authorize_exception`) approves or rejects it. An approval is consumed
 * by the next prospect the seller creates and expires at `expiresAt` (end of the tenant's day).
 */
export const prospectCreationExceptions = pgTable(
  "prospect_creation_exceptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    sellerUserId: text().notNull(),
    branchId: uuid(),
    status: prospectExceptionStatusEnum().notNull().default("pending"),
    reason: varchar({ length: 500 }),
    /** Overdue follow-ups the seller had when asking (context for the authorizer). */
    overdueCount: integer().notNull().default(0),
    decidedByUserId: text().references(() => users.id, { onDelete: "set null" }),
    decidedAt: tz(),
    expiresAt: tz(),
    usedAt: tz(),
    usedProspectId: uuid(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.sellerUserId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "prospect_exceptions_tenant_seller_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "prospect_exceptions_tenant_branch_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.usedProspectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "prospect_exceptions_tenant_prospect_fk",
    }).onDelete("cascade"),
    index("prospect_exceptions_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
    index("prospect_exceptions_tenant_seller_idx").on(t.tenantId, t.sellerUserId, t.status),
  ],
);

export type ProspectCreationException = typeof prospectCreationExceptions.$inferSelect;
export type ProspectExceptionStatus = (typeof prospectExceptionStatusEnum.enumValues)[number];
