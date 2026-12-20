import { sql } from "drizzle-orm";
import {
  foreignKey,
  index,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { branches } from "./branches";
import { memberships } from "./memberships";
import { tenants } from "./tenants";

export const phoneChangeStatusEnum = pgEnum("phone_change_status", [
  "pending",
  "approved",
  "rejected",
]);

/**
 * A member without `profile:change_phone` (sellers) captures their WhatsApp number once; to change
 * it afterwards they ask here and an approver (`users:approve_phone_change`, branch managers only
 * for their branch) approves it, which writes `requestedPhone` to the membership, or rejects it.
 * One pending request per member at a time.
 */
export const phoneChangeRequests = pgTable(
  "phone_change_requests",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text().notNull(),
    /** The member's branch when asking: what a branch manager's scope looks at. */
    branchId: uuid(),
    status: phoneChangeStatusEnum().notNull().default("pending"),
    /** Number on the membership when asking (history: what the approval replaced). */
    previousPhone: varchar({ length: 30 }),
    requestedPhone: varchar({ length: 30 }).notNull(),
    reason: varchar({ length: 500 }),
    decidedByUserId: text().references(() => users.id, { onDelete: "set null" }),
    decidedAt: tz(),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.userId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "phone_change_requests_tenant_member_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "phone_change_requests_tenant_branch_fk",
    }).onDelete("restrict"),
    uniqueIndex("phone_change_requests_one_pending_unique")
      .on(t.tenantId, t.userId)
      .where(sql`${t.status} = 'pending'`),
    index("phone_change_requests_tenant_status_idx").on(t.tenantId, t.status, t.createdAt),
  ],
);

export type PhoneChangeRequest = typeof phoneChangeRequests.$inferSelect;
export type PhoneChangeStatus = (typeof phoneChangeStatusEnum.enumValues)[number];
