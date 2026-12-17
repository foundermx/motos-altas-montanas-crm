"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getCatalogLabels, getInteractionOrThrow } from "../queries/get-interaction-or-throw";
import { deleteInteractionSchema } from "../schemas/interaction-schema";

/**
 * Soft-deletes an interaction (managers and admins only): the row is marked with when and by whom
 * and disappears from the app, but stays in the database as part of the lead's history.
 */
export async function deleteInteraction(input: unknown) {
  return runAction(
    {
      schema: deleteInteractionSchema,
      permission: "interactions:delete",
      handler: async ({ input, ctx }) => {
        const { interaction, prospect } = await getInteractionOrThrow(ctx, input.id);
        const labels = await getCatalogLabels(ctx, [interaction.typeId]);
        const typeLabel = labels.get(interaction.typeId) ?? "Interacción";

        await db.transaction(async (tx) => {
          const marked = await tx
            .update(interactions)
            .set({ deletedAt: new Date(), deletedByUserId: ctx.userId })
            .where(
              and(
                eq(interactions.id, interaction.id),
                eq(interactions.tenantId, ctx.tenantId),
                isNull(interactions.deletedAt),
              ),
            )
            .returning({ id: interactions.id });
          if (marked.length === 0) throw AppError.notFound("Interacción");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "interaction.deleted",
            entityType: "interaction",
            entityId: interaction.id,
            entityLabel: `${typeLabel} · ${fullName(prospect.firstName, prospect.lastName)}`,
            branchId: prospect.branchId,
            metadata: {
              prospectId: prospect.id,
              typeLabel,
              occurredAt: interaction.occurredAt.toISOString(),
              authorUserId: interaction.userId,
            },
          });
        });

        revalidatePath(`/prospects/${prospect.id}`);
        return { id: interaction.id };
      },
    },
    input,
  );
}
