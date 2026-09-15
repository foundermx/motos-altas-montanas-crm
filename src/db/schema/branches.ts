import { boolean, index, pgTable, text, unique, uuid, varchar } from "drizzle-orm/pg-core";

import { timestamps } from "./_helpers";
import { tenants } from "./tenants";

export const branches = pgTable(
  "branches",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar({ length: 120 }).notNull(),
    code: varchar({ length: 20 }),
    address: text(),
    city: varchar({ length: 120 }),
    phone: varchar({ length: 30 }),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    // Composite target so referencing tables can enforce same-tenant integrity.
    unique("branches_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("branches_tenant_id_name_unique").on(t.tenantId, t.name),
    index("branches_tenant_id_idx").on(t.tenantId),
  ],
);

export type Branch = typeof branches.$inferSelect;
