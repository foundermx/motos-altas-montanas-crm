import { boolean, integer, jsonb, pgTable, uuid, varchar } from "drizzle-orm/pg-core";

import { timestamps } from "./_helpers";

/**
 * Per-tenant configuration that is not worth normalizing into its own table.
 * Keep this small and generic — never put client-specific rules here.
 */
export type TenantSettings = {
  timezone?: string;
  currency?: string;
  locale?: string;
  /** Months to keep operational audit rows (see `lib/audit/retention.ts`). Default 3. */
  activityRetentionMonths?: number;
  /** Months without activity before a manager may delete a prospect (see `prospect-retention.ts`). Default 2. */
  prospectDeleteAfterMonths?: number;
  /** Months without activity after which the daily job deletes a non-converted prospect. Default 6. */
  prospectAutoDeleteMonths?: number;
  /** Minutes without activity before a session is closed (see `lib/auth/session-idle.ts`). Default 5. */
  sessionIdleMinutes?: number;
  /** Days ahead a seller may move an overdue follow-up (see `follow-up-limits.ts`). Default 7. */
  followUpRescheduleDays?: number;
  /** Per-tenant names/colors of the three fixed temperature levels (rules never change). */
  temperatureLabels?: Partial<Record<"cold" | "warm" | "hot", { label?: string; color?: string }>>;
};

/** A tenant is an organization using the platform (first tenant: Motos de las Altas Montañas). */
export const tenants = pgTable("tenants", {
  id: uuid().primaryKey().defaultRandom(),
  name: varchar({ length: 160 }).notNull(),
  slug: varchar({ length: 80 }).notNull().unique(),
  isActive: boolean().notNull().default(true),
  settings: jsonb().$type<TenantSettings>().notNull().default({}),
  /** Last consecutive prospect number handed out (`prospects.folio`). Incremented under row lock. */
  lastProspectFolio: integer().notNull().default(0),
  ...timestamps,
});

export type Tenant = typeof tenants.$inferSelect;
