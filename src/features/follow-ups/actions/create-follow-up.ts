"use server";

import { db } from "@/db/client";
import { getStageRowOrThrow } from "@/features/catalogs/queries/get-stage-or-throw";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { runAction } from "@/lib/actions/run-action";

import { createFollowUpSchema } from "../schemas/follow-up-schema";
import { revalidateFollowUpPaths } from "../services/revalidate";
import { assertDueAt, insertFollowUp, prepareFollowUp } from "../services/schedule-follow-up";

/** Schedules a follow-up for a prospect. Default assignee: the prospect's seller, else the actor. */
export async function createFollowUp(input: unknown) {
  return runAction(
    {
      schema: createFollowUpSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        assertDueAt(input.dueAt, new Date());
        const prospect = await getProspectOrThrow(ctx, input.prospectId);
        const stage = await getStageRowOrThrow(ctx, prospect.stageId);
        const followUp = await prepareFollowUp(ctx, prospect, stage, input);
        const id = await db.transaction((tx) => insertFollowUp(tx, ctx, prospect, followUp));

        revalidateFollowUpPaths(prospect.id);
        return { id };
      },
    },
    input,
  );
}
