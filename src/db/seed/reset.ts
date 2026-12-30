import { sql } from "drizzle-orm";

import { db } from "@/db/client";

import { assertNotProduction } from "./guard";

/** Truncates every application table (dev only). Run `pnpm db:seed` afterwards. */
async function main() {
  assertNotProduction("db:reset");
  await db.execute(sql`
    TRUNCATE TABLE
      notifications, phone_change_requests, prospect_duplicate_requests, prospect_creation_exceptions, activity_logs, follow_ups, interactions, prospect_products, prospects,
      catalog_items, pipeline_stages, products, memberships, branches, tenants,
      verifications, accounts, sessions, users
    RESTART IDENTITY CASCADE
  `);
  console.log("Database reset complete.");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
