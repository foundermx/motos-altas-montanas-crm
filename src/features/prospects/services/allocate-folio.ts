import "server-only";

import { eq, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { tenants } from "@/db/schema/tenants";

/**
 * Hands out the next consecutive prospect number of a tenant. The UPDATE row-locks the tenant
 * until the surrounding transaction ends, so concurrent creations get distinct, gap-free folios
 * (a rolled-back creation releases its number).
 */
export async function allocateProspectFolio(tx: DbExecutor, tenantId: string): Promise<number> {
  const [row] = await tx
    .update(tenants)
    .set({ lastProspectFolio: sql`${tenants.lastProspectFolio} + 1` })
    .where(eq(tenants.id, tenantId))
    .returning({ folio: tenants.lastProspectFolio });
  if (!row) throw new Error("allocateProspectFolio: tenant not found");
  return row.folio;
}
