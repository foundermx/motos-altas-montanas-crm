import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { env } from "@/lib/env";

import * as schema from "./schema";
import * as relations from "./relations";

/**
 * Single PostgreSQL client for the app runtime.
 *
 * - `prepare: false` is required for Supabase's transaction pooler (PgBouncer)
 *   and is harmless for direct connections.
 * - `casing: "snake_case"` maps camelCase schema properties to snake_case columns.
 * - The instance is cached on `globalThis` so Next.js dev HMR doesn't leak connections.
 */
const globalForDb = globalThis as unknown as { __crmSql?: ReturnType<typeof postgres> };

const sql =
  globalForDb.__crmSql ??
  postgres(env.DATABASE_URL, {
    prepare: false,
    max: env.NODE_ENV === "production" ? 10 : 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });

if (env.NODE_ENV !== "production") {
  globalForDb.__crmSql = sql;
}

export const db = drizzle(sql, { schema: { ...schema, ...relations }, casing: "snake_case" });

export type Database = typeof db;
/** Transaction handle type — accepted by every data-access function that may run inside a tx. */
export type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];
