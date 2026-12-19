import {
  boolean,
  customType,
  foreignKey,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps, tz } from "./_helpers";
import { tenants } from "./tenants";

/** Shape of the moto: decides its silhouette when there is no photo. */
export const productTypeEnum = pgEnum("product_type", ["motorcycle", "scooter", "work"]);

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
    /** Null only on products from before the field existed (the form requires it). */
    type: productTypeEnum(),
    /** Set while the product has a photo (`product_photos`); versions its URL. */
    photoUpdatedAt: tz(),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    unique("products_tenant_id_id_unique").on(t.tenantId, t.id),
    index("products_tenant_id_is_active_idx").on(t.tenantId, t.isActive),
  ],
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/**
 * One optional photo per product, kept apart so listing products never reads image bytes. The
 * browser shrinks it before uploading (~100 KB), small enough to live in the database.
 */
export const productPhotos = pgTable(
  "product_photos",
  {
    productId: uuid().primaryKey(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    /** JPEG bytes. */
    data: bytea().notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.productId],
      foreignColumns: [products.tenantId, products.id],
      name: "product_photos_tenant_product_fk",
    }).onDelete("cascade"),
  ],
);

export type ProductType = (typeof productTypeEnum.enumValues)[number];
export type Product = typeof products.$inferSelect;
