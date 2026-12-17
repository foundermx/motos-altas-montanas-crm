import "server-only";

import { and, eq, inArray, isNull } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { catalogItems } from "@/db/schema/catalogs";
import { interactions, type Interaction } from "@/db/schema/interactions";
import type { Prospect } from "@/db/schema/prospects";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Loads an interaction of the current tenant and its prospect (scope enforced through
 * `getProspectOrThrow`). Anything out of tenant/scope, or already deleted, is NOT_FOUND.
 */
export async function getInteractionOrThrow(
  ctx: TenantContext,
  id: string,
  executor: DbExecutor = db,
): Promise<{ interaction: Interaction; prospect: Prospect }> {
  const [row] = await executor
    .select()
    .from(interactions)
    .where(
      and(
        eq(interactions.id, id),
        eq(interactions.tenantId, ctx.tenantId),
        isNull(interactions.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw AppError.notFound("Interacción");
  const prospect = await getProspectOrThrow(ctx, row.prospectId, executor);
  return { interaction: row, prospect };
}

/** Labels of catalog items of the tenant, by id (for audit metadata / entity labels). */
export async function getCatalogLabels(
  ctx: TenantContext,
  ids: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: catalogItems.id, label: catalogItems.label })
    .from(catalogItems)
    .where(and(eq(catalogItems.tenantId, ctx.tenantId), inArray(catalogItems.id, unique)));
  return new Map(rows.map((r) => [r.id, r.label]));
}
