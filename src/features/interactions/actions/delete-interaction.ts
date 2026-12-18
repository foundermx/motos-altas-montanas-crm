"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import { getStageOrThrow } from "@/features/catalogs/queries/get-catalog-options";
import { needsContact } from "@/features/prospects/services/stage-history-rules";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { countContactInteractions } from "../queries/contact-interactions";
import { getCatalogLabels, getInteractionOrThrow } from "../queries/get-interaction-or-throw";
import { deleteInteractionSchema } from "../schemas/interaction-schema";

/**
 * Soft-deletes an interaction (managers and admins only): the row is marked with when and by whom
 * and disappears from the app, but stays in the database as part of the lead's history. The lead's
 * "Último contacto" is recomputed from what is left; the deletion shows in the lead's history.
 * A lead past Nuevo never loses its last interaction with contact (the stage rests on it).
 */
export async function deleteInteraction(input: unknown) {
  return runAction(
    {
      schema: deleteInteractionSchema,
      permission: "interactions:delete",
      handler: async ({ input, ctx }) => {
        const { interaction, prospect } = await getInteractionOrThrow(ctx, input.id);
        const labels = await getCatalogLabels(ctx, [
          interaction.typeId,
          interaction.outcomeId ?? "",
        ]);
        const typeLabel = labels.get(interaction.typeId) ?? "Interacción";
        const outcomeLabel = interaction.outcomeId
          ? (labels.get(interaction.outcomeId) ?? null)
          : null;
        const stage = await getStageOrThrow(ctx, prospect.stageId);

        await db.transaction(async (tx) => {
          if (needsContact(stage.category)) {
            const total = await countContactInteractions(tx, ctx.tenantId, prospect.id);
            const left = await countContactInteractions(tx, ctx.tenantId, prospect.id, {
              excludeId: interaction.id,
            });
            // ponytail: two managers deleting the last two at the same instant could both pass;
            // lock the prospect row (`for update`) if that ever happens.
            if (left === 0 && total > 0) {
              throw AppError.businessRule(
                `Es la única interacción con contacto de un prospecto en ${stage.name}; registra otra antes de borrarla`,
              );
            }
          }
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
          // Same sources that move it forward: interactions and completed follow-ups (null when
          // none is left). ponytail: an alta made directly outside Nuevo also counted as contact;
          // read the stage of `prospect.created` if losing it after deleting every call matters.
          await tx
            .update(prospects)
            .set({
              lastContactAt: sql`greatest(
                (select max(${interactions.occurredAt}) from ${interactions}
                  where ${interactions.tenantId} = ${ctx.tenantId}
                    and ${interactions.prospectId} = ${prospect.id}
                    and ${interactions.deletedAt} is null),
                (select max(${followUps.completedAt}) from ${followUps}
                  where ${followUps.tenantId} = ${ctx.tenantId}
                    and ${followUps.prospectId} = ${prospect.id}
                    and ${followUps.status} = 'completed')
              )`,
              // A correction, not activity on the lead: "Última actividad" must not move.
              updatedAt: sql`${prospects.updatedAt}`,
            })
            .where(and(eq(prospects.id, prospect.id), eq(prospects.tenantId, ctx.tenantId)));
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
              // What was deleted, readable in the history (46): the row is hidden from the app.
              outcomeLabel,
              notes: interaction.notes,
              occurredAt: interaction.occurredAt.toISOString(),
              authorUserId: interaction.userId,
            },
          });
        });

        revalidatePath(`/prospects/${prospect.id}`);
        revalidatePath("/prospects");
        return { id: interaction.id };
      },
    },
    input,
  );
}
