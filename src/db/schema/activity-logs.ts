import {
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { branches } from "./branches";
import { tenants } from "./tenants";

/** `{ field: { from, to } }` — only fields that actually changed. */
export type ActivityChanges = Record<string, { from: unknown; to: unknown }>;

/**
 * Audit trail (M09). Written exclusively through `recordActivity()` so every module logs
 * the same way. Answers: who, did what, on which entity, when, and what changed.
 */
export const activityLogs = pgTable(
  "activity_logs",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** Null for system/seed actions. */
    actorUserId: text().references(() => users.id, { onDelete: "set null" }),
    /** Branch the affected entity belongs to (enables branch-scoped log visibility). */
    branchId: uuid(),
    /** Dotted verb, e.g. `prospect.created`, `prospect.stage_changed`, `user.role_changed`. */
    action: varchar({ length: 80 }).notNull(),
    entityType: varchar({ length: 60 }).notNull(),
    entityId: varchar({ length: 64 }).notNull(),
    /** Human-readable label captured at write time (survives renames/deletes). */
    entityLabel: varchar({ length: 200 }),
    changes: jsonb().$type<ActivityChanges>(),
    metadata: jsonb().$type<Record<string, unknown>>(),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.branchId],
      foreignColumns: [branches.tenantId, branches.id],
      name: "activity_logs_tenant_branch_fk",
    }).onDelete("restrict"),
    index("activity_logs_tenant_created_idx").on(t.tenantId, t.createdAt),
    index("activity_logs_tenant_entity_idx").on(t.tenantId, t.entityType, t.entityId),
    index("activity_logs_tenant_actor_idx").on(t.tenantId, t.actorUserId),
    index("activity_logs_tenant_branch_idx").on(t.tenantId, t.branchId),
  ],
);

export type ActivityLog = typeof activityLogs.$inferSelect;
