import "server-only";

import { and, asc, eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import { products } from "@/db/schema/products";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";

import { productLabel } from "../product-label";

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
 * Ensures every id is a product of the tenant (the motos of a lead). Inactive products are
 * accepted only when the lead already carried them (`allowInactiveIds`). Returns the labels of
 * every product looked up (requested and allowed), for audit messages.
 */
export async function assertProductsOfTenant(
  ctx: TenantContext,
  ids: readonly string[],
  opts: { allowInactiveIds?: readonly string[] } = {},
): Promise<Map<string, string>> {
  const allowed = new Set(opts.allowInactiveIds ?? []);
  const rows = await db
    .select({
      id: products.id,
      isActive: products.isActive,
      name: products.name,
      brand: products.brand,
      model: products.model,
    })
    .from(products)
    .where(and(eq(products.tenantId, ctx.tenantId), inArray(products.id, [...ids, ...allowed])));
  const ok = ids.every((id) => {
    const row = rows.find((r) => r.id === id);
    return row && (row.isActive || allowed.has(id));
  });
  if (!ok) {
    throw AppError.validation("Moto inválida", {
      products: ["Alguna moto no existe o está inactiva en el catálogo"],
    });
  }
  return new Map(rows.map((r) => [r.id, productLabel(r)]));
}
