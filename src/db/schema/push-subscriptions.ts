import { foreignKey, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

import { memberships } from "./memberships";
import { tenants } from "./tenants";

/**
 * Browsers that receive the bell's notices as system notifications (Web Push), one row per
 * device. The endpoint is unique: whoever turns notices on last in a browser owns it.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: text().notNull(),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.userId],
      foreignColumns: [memberships.tenantId, memberships.userId],
      name: "push_subscriptions_tenant_member_fk",
    }).onDelete("cascade"),
    index("push_subscriptions_tenant_user_idx").on(t.tenantId, t.userId),
  ],
);
