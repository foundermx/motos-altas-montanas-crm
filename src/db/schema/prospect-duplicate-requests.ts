import { sql } from "drizzle-orm";
import { foreignKey, index, pgTable, text, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { branches } from "./branches";
import { memberships } from "./memberships";
import { prospectExceptionStatusEnum } from "./prospect-creation-exceptions";
import { prospects } from "./prospects";
import { tenants } from "./tenants";

/**
 * Someone tried to register a prospect whose phone already belongs to ANOTHER seller's live lead.
 * The managers of both branches, the Director and the Supervisor are told; an authorizer who covers
 * the original lead's branch presses "Llegamos a un acuerdo" (approved) or rejects it. An approval
 * never expires and lets `sellerUserId` register that phone once (`used`). The original lead is
 * never touched. One open (pending/approved) request per seller and phone.
 */
export const prospectDuplicateRequests = pgTable(
  "prospect_duplicate_requests",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** Who wants to register the client. */
    sellerUserId: text().notNull(),
    /** Branch of the lead to be created (the requester's side). */
    branchId: uuid(),
    /** The live lead that blocked it; its CURRENT branch decides who may authorize. */
    existingProspectId: uuid().notNull(),
    phone: varchar({ length: 30 }).notNull(),
    phoneNormalized: varchar({ length: 20 }).notNull(),
    status: prospectExceptionStatusEnum().notNull().default("pending"),
    decidedByUserId: text().references(() => users.id, { onDelete: "set null" }),
    decidedAt: tz(),
    usedAt: tz(),
    usedProspectId: uuid(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.sellerUserId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "prospect_duplicate_requests_tenant_seller_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "prospect_duplicate_requests_tenant_branch_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.existingProspectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "prospect_duplicate_requests_tenant_existing_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.usedProspectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "prospect_duplicate_requests_tenant_used_fk",
    }).onDelete("cascade"),
    uniqueIndex("prospect_duplicate_requests_one_open_unique")
      .on(t.tenantId, t.sellerUserId, t.phoneNormalized)
      .where(sql`${t.status} in ('pending', 'approved')`),
    index("prospect_duplicate_requests_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
  ],
);

export type ProspectDuplicateRequest = typeof prospectDuplicateRequests.$inferSelect;
