"use server";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { getStageRowOrThrow } from "@/features/catalogs/queries/get-stage-or-throw";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { fullName } from "@/lib/utils/format";

import { createFollowUpSchema } from "../schemas/follow-up-schema";
import {
  closedLeadFollowUpMessage,
  exceedsFollowUpHorizon,
  isPastDueAt,
  MAX_FOLLOW_UP_MONTHS_AHEAD,
  PAST_DUE_AT_MESSAGE,
} from "../services/follow-up-limits";
import { revalidateFollowUpPaths } from "../services/revalidate";

/** Schedules a follow-up for a prospect. Default assignee: the prospect's seller, else the actor. */
export async function createFollowUp(input: unknown) {
  return runAction(
    {
      schema: createFollowUpSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const now = new Date();
        if (isPastDueAt(input.dueAt, now)) {
          throw AppError.validation(PAST_DUE_AT_MESSAGE, { dueAt: [PAST_DUE_AT_MESSAGE] });
        }
        if (exceedsFollowUpHorizon(input.dueAt, now)) {
          throw AppError.validation(`Máximo ${MAX_FOLLOW_UP_MONTHS_AHEAD} meses a futuro`, {
            dueAt: [`Máximo ${MAX_FOLLOW_UP_MONTHS_AHEAD} meses a futuro`],
          });
        }
        const prospect = await getProspectOrThrow(ctx, input.prospectId);
        const closed = closedLeadFollowUpMessage(await getStageRowOrThrow(ctx, prospect.stageId));
        if (closed) throw AppError.businessRule(closed);
        const assignedUserId = input.assignedUserId ?? prospect.assignedUserId ?? ctx.userId;
        const assignee = await assertAssignable(ctx, assignedUserId, prospect.branchId);
        if (input.typeId) await assertCatalogItem(ctx, "interaction_type", input.typeId);

        const id = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(followUps)
            .values({
              tenantId: ctx.tenantId,
              prospectId: prospect.id,
              assignedUserId: assignee.id,
              createdByUserId: ctx.userId,
              title: input.title,
              typeId: input.typeId ?? null,
              dueAt: input.dueAt,
              notes: input.notes ?? null,
            })
            .returning({ id: followUps.id });
          if (!row) throw new Error("insert returned no row");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.created",
            entityType: "follow_up",
            entityId: row.id,
            entityLabel: input.title,
            branchId: prospect.branchId,
            metadata: {
              prospectId: prospect.id,
              prospectName: fullName(prospect.firstName, prospect.lastName),
              dueAt: input.dueAt.toISOString(),
              assignedUserId: assignee.id,
              assignedUserName: assignee.name,
            },
          });
          return row.id;
        });

        revalidateFollowUpPaths(prospect.id);
        return { id };
      },
    },
    input,
  );
}
