import "server-only";

import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { productPhotos, products } from "@/db/schema/products";
import type { TenantContext } from "@/lib/tenant/types";

/** Stores, replaces or removes (`null`) the photo of a product of this tenant; `undefined` = leave it. */
export async function saveProductPhoto(
  tx: DbExecutor,
  ctx: TenantContext,
  productId: string,
  photo: Buffer | null | undefined,
): Promise<void> {
  if (photo === undefined) return;
  if (photo === null) {
    await tx
      .delete(productPhotos)
      .where(and(eq(productPhotos.productId, productId), eq(productPhotos.tenantId, ctx.tenantId)));
  } else {
    await tx
      .insert(productPhotos)
      .values({ productId, tenantId: ctx.tenantId, data: photo })
      .onConflictDoUpdate({ target: productPhotos.productId, set: { data: photo } });
  }
  await tx
    .update(products)
    .set({ photoUpdatedAt: photo === null ? null : new Date() })
    .where(and(eq(products.id, productId), eq(products.tenantId, ctx.tenantId)));
}
