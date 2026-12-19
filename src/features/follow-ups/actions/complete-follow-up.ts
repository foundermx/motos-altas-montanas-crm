"use server";

import { and, eq } from "drizzle-orm";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prepareContact, writeContact } from "@/features/interactions/services/log-contact";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { canAccessRecord } from "@/lib/permissions/scope";

import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { COMPLETION_TYPE_REQUIRED, completeFollowUpSchema } from "../schemas/follow-up-schema";
import { revalidateFollowUpPaths } from "../services/revalidate";

/**
 * Marks a pending follow-up as completed, appending the required note of how it went. Completing
 * is a contact: it logs an interaction (the follow-up's type, or the one chosen) with that note, so
 * the history and "Último contacto" agree (47). Its outcome may move the stage and its next step be
 * scheduled in the same transaction, like `createInteraction`.
 */
export async function completeFollowUp(input: unknown) {
  return runAction(
    {
      schema: completeFollowUpSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const { followUp, prospect } = await getFollowUpOrThrow(ctx, input.id);
        if (followUp.status !== "pending") {
          throw AppError.businessRule("El seguimiento ya no está pendiente");
        }
        // Only when the actor sees the lead (not when they reach the follow-up only as its assignee).
        const logsContact = canAccessRecord(ctx, prospect);
        const typeId = input.typeId ?? followUp.typeId;
        const now = new Date();
        if (!logsContact && (input.stageId || input.nextFollowUp)) {
          throw AppError.notFound("Prospecto");
        }
        let contact = null;
        if (logsContact) {
          if (!typeId) {
            throw AppError.validation(COMPLETION_TYPE_REQUIRED, {
              typeId: [COMPLETION_TYPE_REQUIRED],
            });
          }
          contact = await prepareContact(ctx, prospect, { ...input, typeId }, now);
        }
        const nowIso = now.toISOString();
        // The schema requires the note (MIN_COMPLETION_NOTE_LENGTH), overdue or not.
        const notes = followUp.notes
          ? `${followUp.notes}\n\nResultado: ${input.notes}`
          : `Resultado: ${input.notes}`;

        await db.transaction(async (tx) => {
          const updated = await tx
            .update(followUps)
            .set({ status: "completed", completedAt: now, notes })
            .where(
              and(
                eq(followUps.id, followUp.id),
                eq(followUps.tenantId, ctx.tenantId),
                eq(followUps.status, "pending"),
              ),
            )
            .returning({ id: followUps.id });
          if (updated.length === 0) {
            throw AppError.businessRule("El seguimiento ya no está pendiente");
          }
          // Completing counts as contact: same write as logging an interaction.
          if (contact) {
            await writeContact(tx, ctx, prospect, contact, {
              occurredAt: now,
              notes: `${followUp.title}: ${input.notes}`,
              followUpId: followUp.id,
            });
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.completed",
            entityType: "follow_up",
            entityId: followUp.id,
            entityLabel: followUp.title,
            branchId: prospect.branchId,
            changes: { status: { from: followUp.status, to: "completed" } },
            metadata: {
              prospectId: prospect.id,
              completedAt: nowIso,
              ...(input.notes ? { resultNotes: input.notes } : {}),
            },
          });
        });

        revalidateFollowUpPaths(prospect.id);
        if (contact?.move) revalidatePath("/pipeline");
        return { id: followUp.id };
      },
    },
    input,
  );
}
