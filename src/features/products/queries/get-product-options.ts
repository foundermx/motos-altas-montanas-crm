import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import { products } from "@/db/schema/products";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

export type ProductOption = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  price: string | null;
};

/** Active products of the tenant for selects. */
export async function getProductOptions(ctx: TenantContext): Promise<ProductOption[]> {
  return db
    .select({
      id: products.id,
      name: products.name,
      brand: products.brand,
      model: products.model,
      price: products.price,
    })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), eq(products.isActive, true)))
    .orderBy(asc(products.name));
}

/** Ensures every id is a product of the tenant (inactive allowed so existing links survive). */
export async function assertProductsBelongToTenant(
  ctx: TenantContext,
  ids: string[],
): Promise<void> {
  if (ids.length === 0) return;
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, ids)));
  if (rows.length !== new Set(ids).size) {
    throw AppError.validation("Producto inválido", {
      productIds: ["Uno o más productos no existen"],
    });
  }
}
