"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { products } from "@/db/schema/products";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { getProductOrThrow } from "../queries/get-product-or-throw";
import { setProductActiveSchema } from "../schemas/product-schema";

/** Products are deactivated, never deleted: prospect_products links must survive. */
export async function setProductActive(input: unknown) {
  return runAction(
    {
      schema: setProductActiveSchema,
      permission: "products:manage",
      handler: async ({ input, ctx }) => {
        const before = await getProductOrThrow(ctx, input.id);
        if (before.isActive === input.isActive) return { id: input.id };

        await db.transaction(async (tx) => {
          await tx
            .update(products)
            .set({ isActive: input.isActive })
            .where(and(eq(products.id, input.id), eq(products.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: input.isActive ? "product.activated" : "product.deactivated",
            entityType: "product",
            entityId: input.id,
            entityLabel: before.name,
          });
        });
        revalidatePath("/products", "layout");
        revalidatePath("/prospects");
        return { id: input.id };
      },
    },
    input,
  );
}
