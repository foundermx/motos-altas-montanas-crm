import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps } from "./_helpers";
import { tenants } from "./tenants";

/** Tenant-owned product catalog (motorcycles for the first tenant, but generic by design). */
export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar({ length: 160 }).notNull(),
    brand: varchar({ length: 80 }),
    model: varchar({ length: 80 }),
    year: integer(),
    price: numeric({ precision: 12, scale: 2 }),
    description: text(),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    unique("products_tenant_id_id_unique").on(t.tenantId, t.id),
    index("products_tenant_id_is_active_idx").on(t.tenantId, t.isActive),
  ],
);

export type Product = typeof products.$inferSelect;
