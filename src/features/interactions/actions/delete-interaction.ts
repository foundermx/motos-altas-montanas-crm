"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getCatalogLabels, getInteractionOrThrow } from "../queries/get-interaction-or-throw";
import { deleteInteractionSchema } from "../schemas/interaction-schema";
import { canDeleteInteraction } from "../services/can-delete-interaction";

export async function deleteInteraction(input: unknown) {
  return runAction(
    {
      schema: deleteInteractionSchema,
      permission: "interactions:create",
      handler: async ({ input, ctx }) => {
        const { interaction, prospect } = await getInteractionOrThrow(ctx, input.id);
        if (!canDeleteInteraction(ctx, interaction)) {
          throw AppError.forbidden("Solo el autor o un gerente pueden eliminar esta interacción");
        }
        const labels = await getCatalogLabels(ctx, [interaction.typeId]);
        const typeLabel = labels.get(interaction.typeId) ?? "Interacción";

        await db.transaction(async (tx) => {
          await tx
            .delete(interactions)
            .where(
              and(eq(interactions.id, interaction.id), eq(interactions.tenantId, ctx.tenantId)),
            );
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
