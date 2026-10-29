import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { prospectProducts } from "@/db/schema/prospects";

import type { ProductLine } from "./product-lines";

/** Current moto lines of a prospect, principal first. The caller already checked scope. */
export async function getProductLines(
  tenantId: string,
  prospectId: string,
  executor: DbExecutor = db,
): Promise<ProductLine[]> {
  return executor
    .select({ productId: prospectProducts.productId, quantity: prospectProducts.quantity })
    .from(prospectProducts)
    .where(
      and(eq(prospectProducts.tenantId, tenantId), eq(prospectProducts.prospectId, prospectId)),
    )
    .orderBy(asc(prospectProducts.position));
}

/** Replaces the moto lines of a prospect (inside the caller's transaction). */
export async function replaceProductLines(
  tx: DbExecutor,
  tenantId: string,
  prospectId: string,
  lines: readonly ProductLine[],
): Promise<void> {
  await tx
    .delete(prospectProducts)
    .where(
      and(eq(prospectProducts.tenantId, tenantId), eq(prospectProducts.prospectId, prospectId)),
    );
  await tx.insert(prospectProducts).values(
    lines.map((l, position) => ({
      tenantId,
      prospectId,
      productId: l.productId,
      quantity: l.quantity,
      position,
    })),
  );
}

/** Readable, order-sensitive representation for the audit diff ("Italika FT150 ×2, …"). */
export function productLinesSignature(
  lines: readonly ProductLine[],
  labels: ReadonlyMap<string, string>,
): string {
  return lines.map((l) => `${labels.get(l.productId) ?? "Moto"} ×${l.quantity}`).join(", ");
}
