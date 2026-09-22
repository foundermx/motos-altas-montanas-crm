import { boolean, jsonb, pgTable, uuid, varchar } from "drizzle-orm/pg-core";

import { timestamps } from "./_helpers";

/**
 * Per-tenant configuration that is not worth normalizing into its own table.
 * Keep this small and generic — never put client-specific rules here.
 */
export type TenantSettings = {
  timezone?: string;
  currency?: string;
  locale?: string;
  /** Months to keep operational audit rows (see `lib/audit/retention.ts`). Default 12. */
  activityRetentionMonths?: number;
};

/** A tenant is an organization using the platform (first tenant: Motos de las Altas Montañas). */
export const tenants = pgTable("tenants", {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 160 }).notNull(),
  slug: varchar({ length: 80 }).notNull().unique(),
  isActive: boolean().notNull().default(true),
  settings: jsonb().$type<TenantSettings>().notNull().default({}),
  ...timestamps,
});

export type Tenant = typeof tenants.$inferSelect;
