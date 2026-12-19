"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { products } from "@/db/schema/products";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { createProductSchema } from "../schemas/product-schema";
import { saveProductPhoto } from "../services/save-product-photo";

export async function createProduct(input: unknown) {
  return runAction(
    {
      schema: createProductSchema,
      permission: "products:manage",
      handler: async ({ input, ctx }) => {
        const { photo, ...fields } = input;
        const product = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(products)
            .values({ tenantId: ctx.tenantId, ...fields })
            .returning();
          if (!row) throw new Error("insert returned no row");
          await saveProductPhoto(tx, ctx, row.id, photo);
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "product.created",
            entityType: "product",
            entityId: row.id,
            entityLabel: row.name,
          });
          return row;
        });
        revalidatePath("/products");
        revalidatePath("/prospects");
        return { id: product.id };
      },
    },
    input,
  );
}
