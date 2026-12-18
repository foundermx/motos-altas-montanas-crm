"use server";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { getCatalogLabels } from "@/features/interactions/queries/get-interaction-or-throw";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { canAccessRecord } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";

import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { COMPLETION_TYPE_REQUIRED, completeFollowUpSchema } from "../schemas/follow-up-schema";
import { revalidateFollowUpPaths } from "../services/revalidate";

/**
 * Marks a pending follow-up as completed, appending the required note of how it went. Completing
 * is a contact: it logs an interaction (the follow-up's type, or the one chosen) with that note, so
 * the history and "Último contacto" agree (47).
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
        const typeId = followUp.typeId ?? input.typeId ?? null;
        if (logsContact) {
          if (!typeId) {
            throw AppError.validation(COMPLETION_TYPE_REQUIRED, {
              typeId: [COMPLETION_TYPE_REQUIRED],
            });
          }
          await assertCatalogItem(ctx, "interaction_type", typeId);
        }
        const typeLabel = typeId
          ? ((await getCatalogLabels(ctx, [typeId])).get(typeId) ?? "Interacción")
          : null;
        const now = new Date();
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
          // Completing a follow-up counts as contact; last contact only moves forward.
          if (logsContact && typeId) {
            const [logged] = await tx
              .insert(interactions)
              .values({
                tenantId: ctx.tenantId,
                prospectId: prospect.id,
                userId: ctx.userId,
                typeId,
                occurredAt: now,
                notes: `${followUp.title}: ${input.notes}`,
              })
              .returning({ id: interactions.id });
            await recordActivity(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: "interaction.created",
              entityType: "interaction",
              entityId: logged?.id ?? followUp.id,
              entityLabel: `${typeLabel} · ${fullName(prospect.firstName, prospect.lastName)}`,
              branchId: prospect.branchId,
              metadata: {
                prospectId: prospect.id,
                typeLabel,
                occurredAt: nowIso,
                followUpId: followUp.id,
              },
            });
          }
          if (logsContact)
            await tx
              .update(prospects)
              .set({
                lastContactAt: sql`greatest(coalesce(${prospects.lastContactAt}, ${nowIso}::timestamptz), ${nowIso}::timestamptz)`,
              })
              .where(and(eq(prospects.id, prospect.id), eq(prospects.tenantId, ctx.tenantId)));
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
        return { id: followUp.id };
      },
    },
    input,
  );
}
