"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospectProducts, prospects } from "@/db/schema/prospects";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { assertProductsBelongToTenant } from "@/features/products/queries/get-product-options";
import { diffChanges, recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { getProspectProductIds } from "../queries/get-prospect-product-ids";
import { updateProspectSchema } from "../schemas/prospect-schema";

const AUDITED_FIELDS = [
  "firstName",
  "lastName",
  "phone",
  "email",
  "contactMethodId",
  "sourceId",
  "notes",
  "productIds",
] as const;

/** Edits contact/commercial fields. Branch, assignee and stage have their own audited actions. */
export async function updateProspect(input: unknown) {
  return runAction(
    {
      schema: updateProspectSchema,
      permission: "prospects:update",
      handler: async ({ input, ctx }) => {
        const { id, productIds, ...rest } = input;
        // Scope enforced here: a seller can only reach their own prospects.
        const before = await getProspectOrThrow(ctx, id);

        if (rest.contactMethodId)
          await assertCatalogItem(ctx, "contact_method", rest.contactMethodId);
        if (rest.sourceId) await assertCatalogItem(ctx, "lead_source", rest.sourceId);
        await assertProductsBelongToTenant(ctx, productIds);

        const fields = {
          firstName: rest.firstName,
          lastName: rest.lastName ?? null,
          phone: rest.phone ?? null,
          email: rest.email ?? null,
          contactMethodId: rest.contactMethodId ?? null,
          sourceId: rest.sourceId ?? null,
          notes: rest.notes ?? null,
        };
        const label = fullName(fields.firstName, fields.lastName);

        await db.transaction(async (tx) => {
          const beforeProductIds = await getProspectProductIds(ctx, id, tx);

          await tx
            .update(prospects)
            .set(fields)
            .where(and(eq(prospects.id, id), eq(prospects.tenantId, ctx.tenantId)));

          const sameProducts =
            beforeProductIds.length === productIds.length &&
            beforeProductIds.every((pid, i) => pid === productIds[i]);
          if (!sameProducts) {
            await tx
              .delete(prospectProducts)
              .where(
                and(
                  eq(prospectProducts.tenantId, ctx.tenantId),
                  eq(prospectProducts.prospectId, id),
                ),
              );
            if (productIds.length > 0) {
              await tx.insert(prospectProducts).values(
                productIds.map((productId, index) => ({
                  tenantId: ctx.tenantId,
                  prospectId: id,
                  productId,
                  isPrimary: index === 0,
                })),
              );
            }
          }

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.updated",
            entityType: "prospect",
            entityId: id,
            entityLabel: label,
            branchId: before.branchId,
            changes: diffChanges(
              { ...before, productIds: beforeProductIds } as Record<string, unknown>,
              { ...fields, productIds },
              AUDITED_FIELDS,
            ),
          });
        });

        revalidatePath("/prospects");
        revalidatePath(`/prospects/${id}`);
        revalidatePath("/pipeline");
        return { id };
      },
    },
    input,
  );
}
