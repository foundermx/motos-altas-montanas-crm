"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { products } from "@/db/schema/products";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { getProductOrThrow } from "../queries/get-product-or-throw";
import { updateProductSchema } from "../schemas/product-schema";
import { saveProductPhoto } from "../services/save-product-photo";

const AUDITED_FIELDS = ["name", "brand", "model", "year", "price", "type", "description"] as const;

export async function updateProduct(input: unknown) {
  return runAction(
    {
      schema: updateProductSchema,
      permission: "products:manage",
      handler: async ({ input, ctx }) => {
        const { id, photo, ...fields } = input;
        const before = await getProductOrThrow(ctx, id);

        await db.transaction(async (tx) => {
          await tx
            .update(products)
            .set(fields)
            .where(and(eq(products.id, id), eq(products.tenantId, ctx.tenantId)));
          await saveProductPhoto(tx, ctx, id, photo);
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "product.updated",
            entityType: "product",
            entityId: id,
            entityLabel: fields.name,
            changes: diffChanges(before, fields, AUDITED_FIELDS),
          });
        });
        revalidatePath("/products", "layout");
        revalidatePath("/prospects");
        return { id };
      },
    },
    input,
  );
}
