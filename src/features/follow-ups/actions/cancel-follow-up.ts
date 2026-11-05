"use server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";

import { overdueCutoff } from "../queries/count-overdue-follow-ups";
import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { followUpIdSchema } from "../schemas/follow-up-schema";
import { isOverdueLocked } from "../services/follow-up-limits";
import { revalidateFollowUpPaths } from "../services/revalidate";

/** Cancels a pending follow-up (kept for history; use delete to remove it). */
export async function cancelFollowUp(input: unknown) {
  return runAction(
    {
      schema: followUpIdSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const { followUp, prospect } = await getFollowUpOrThrow(ctx, input.id);
        if (followUp.status !== "pending") {
          throw AppError.businessRule("El seguimiento ya no está pendiente");
        }
        if (isOverdueLocked(ctx, followUp, overdueCutoff(ctx))) {
          throw AppError.forbidden(
            "Un seguimiento que ya venció solo lo cancela un gerente; complétalo o reprográmalo",
          );
        }
        await db.transaction(async (tx) => {
          const updated = await tx
            .update(followUps)
            .set({ status: "cancelled" })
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
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.cancelled",
            entityType: "follow_up",
            entityId: followUp.id,
            entityLabel: followUp.title,
            branchId: prospect.branchId,
            changes: { status: { from: followUp.status, to: "cancelled" } },
            metadata: { prospectId: prospect.id },
          });
        });
        revalidateFollowUpPaths(prospect.id);
        return { id: followUp.id };
      },
    },
    input,
  );
}
