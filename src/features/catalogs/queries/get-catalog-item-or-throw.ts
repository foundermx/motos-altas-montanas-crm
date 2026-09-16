import "server-only";

import { and, eq } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { catalogItems, type CatalogItem, type CatalogType } from "@/db/schema/catalogs";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

/** Loads a catalog item of the current tenant and type (active or not) or throws NOT_FOUND. */
export async function getCatalogItemOrThrow(
  ctx: TenantContext,
  type: CatalogType,
  id: string,
  executor: DbExecutor = db,
): Promise<CatalogItem> {
  const [row] = await executor
    .select()
    .from(catalogItems)
    .where(
      and(
        eq(catalogItems.id, id),
        eq(catalogItems.tenantId, ctx.tenantId),
        eq(catalogItems.type, type),
      ),
    )
    .limit(1);
  if (!row) throw AppError.notFound("Elemento de catálogo");
  return row;
}
