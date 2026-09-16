import "server-only";

import { and, eq } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { products, type Product } from "@/db/schema/products";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

/** Loads a product of the current tenant (active or not) or throws NOT_FOUND. */
export async function getProductOrThrow(
  ctx: TenantContext,
  id: string,
  executor: DbExecutor = db,
): Promise<Product> {
  const [row] = await executor
    .select()
    .from(products)
    .where(and(eq(products.id, id), eq(products.tenantId, ctx.tenantId)))
    .limit(1);
  if (!row) throw AppError.notFound("Producto");
  return row;
}
