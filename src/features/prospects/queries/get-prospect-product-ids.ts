import "server-only";

import { and, asc, desc, eq } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { prospectProducts } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";

/** Product ids linked to a prospect, primary first (for diffs and form defaults). */
export async function getProspectProductIds(
  ctx: TenantContext,
  prospectId: string,
  executor: DbExecutor = db,
): Promise<string[]> {
  const rows = await executor
    .select({ productId: prospectProducts.productId })
    .from(prospectProducts)
    .where(
      and(eq(prospectProducts.tenantId, ctx.tenantId), eq(prospectProducts.prospectId, prospectId)),
    )
    .orderBy(desc(prospectProducts.isPrimary), asc(prospectProducts.createdAt));
  return rows.map((r) => r.productId);
}
