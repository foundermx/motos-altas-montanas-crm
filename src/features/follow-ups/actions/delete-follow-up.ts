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
import { canDeleteFollowUp } from "../services/can-delete-follow-up";
import { isOverdueLocked } from "../services/follow-up-limits";
import { revalidateFollowUpPaths } from "../services/revalidate";

/** Permanently removes a follow-up (creator, assignee or `prospects:delete` holders). */
export async function deleteFollowUp(input: unknown) {
  return runAction(
    {
      schema: followUpIdSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const { followUp, prospect } = await getFollowUpOrThrow(ctx, input.id);
        if (!canDeleteFollowUp(ctx, followUp)) {
          throw AppError.forbidden(
            "Solo quien lo creó, el responsable o un gerente pueden eliminarlo",
          );
        }
        if (isOverdueLocked(ctx, followUp, overdueCutoff(ctx))) {
          throw AppError.forbidden(
            "Un seguimiento que ya venció solo lo elimina un gerente; complétalo o reprográmalo",
          );
        }
        await db.transaction(async (tx) => {
          await tx
            .delete(followUps)
            .where(and(eq(followUps.id, followUp.id), eq(followUps.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.deleted",
            entityType: "follow_up",
            entityId: followUp.id,
            entityLabel: followUp.title,
            branchId: prospect.branchId,
            metadata: {
              prospectId: prospect.id,
              status: followUp.status,
              dueAt: followUp.dueAt.toISOString(),
              assignedUserId: followUp.assignedUserId,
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
