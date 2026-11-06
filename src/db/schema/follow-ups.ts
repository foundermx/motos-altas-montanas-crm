import {
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { users } from "./auth";
import { catalogItems } from "./catalogs";
import { memberships } from "./memberships";
import { prospects } from "./prospects";
import { tenants } from "./tenants";

export const followUpStatusEnum = pgEnum("follow_up_status", ["pending", "completed", "cancelled"]);

/** Scheduled follow-ups / tasks / reminders for a prospect (M06). */
export const followUps = pgTable(
  "follow_ups",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    prospectId: uuid().notNull(),
    /** Seller responsible for executing the follow-up. Must be a member of the tenant. */
    assignedUserId: text()
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdByUserId: text().references(() => users.id, { onDelete: "set null" }),
    title: varchar({ length: 160 }).notNull(),
    /** Optional kind (reuses the `interaction_type` catalog: llamada, mensaje, visita…). */
    typeId: uuid(),
    dueAt: timestamp({ withTimezone: true, mode: "date" }).notNull(),
    status: followUpStatusEnum().notNull().default("pending"),
    completedAt: tz(),
    notes: text(),
    /** Times a seller moved it while overdue; see `MAX_OVERDUE_RESCHEDULES`. */
    overdueRescheduleCount: integer().notNull().default(0),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.prospectId],
      foreignColumns: [prospects.tenantId, prospects.id],
      name: "follow_ups_tenant_prospect_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.tenantId, t.assignedUserId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "follow_ups_tenant_member_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [t.tenantId, t.typeId],
      foreignColumns: [catalogItems.tenantId, catalogItems.id],
      name: "follow_ups_tenant_type_fk",
    }).onDelete("restrict"),
    index("follow_ups_tenant_assigned_status_due_idx").on(
      t.tenantId,
      t.assignedUserId,
      t.status,
      t.dueAt,
    ),
    index("follow_ups_tenant_prospect_due_idx").on(t.tenantId, t.prospectId, t.dueAt),
    index("follow_ups_tenant_status_due_idx").on(t.tenantId, t.status, t.dueAt),
  ],
);

export type FollowUp = typeof followUps.$inferSelect;
export type FollowUpStatus = (typeof followUpStatusEnum.enumValues)[number];
