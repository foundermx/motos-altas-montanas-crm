"use server";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { prospects } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { canAccessRecord } from "@/lib/permissions/scope";

import { overdueCutoff } from "../queries/count-overdue-follow-ups";
import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { completeFollowUpSchema } from "../schemas/follow-up-schema";
import { isOverdueLocked, MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";
import { revalidateFollowUpPaths } from "../services/revalidate";

/** Marks a pending follow-up as completed (optionally appending result notes). */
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
        if (
          isOverdueLocked(ctx, followUp, overdueCutoff(ctx)) &&
          (input.notes?.length ?? 0) < MIN_OVERDUE_NOTE_LENGTH
        ) {
          throw AppError.validation(
            "Escribe qué pasó para completar un seguimiento que ya venció",
            {
              notes: ["Describe qué pasó"],
            },
          );
        }
        const now = new Date();
        const nowIso = now.toISOString();
        const notes = input.notes
          ? followUp.notes
            ? `${followUp.notes}\n\nResultado: ${input.notes}`
            : `Resultado: ${input.notes}`
          : followUp.notes;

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
          // Skipped when the actor only reaches the follow-up as its assignee (prospect out of scope).
          if (canAccessRecord(ctx, prospect))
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
