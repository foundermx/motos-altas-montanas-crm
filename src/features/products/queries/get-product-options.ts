import "server-only";

import { and, asc, eq } from "drizzle-orm";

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

/**
 * Ensures `id` is a product of the tenant. Inactive products are accepted only when the record
 * already pointed at them (`allowInactive`), so editing an old prospect does not force a change.
 */
export async function assertProductOfTenant(
  ctx: TenantContext,
  id: string,
  opts: { allowInactive?: boolean } = {},
): Promise<void> {
  const [row] = await db
    .select({ isActive: products.isActive })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), eq(products.id, id)))
    .limit(1);
  if (!row || (!row.isActive && !opts.allowInactive)) {
    throw AppError.validation("Moto inválida", {
      productId: ["La moto no existe o está inactiva en el catálogo"],
    });
  }
}
