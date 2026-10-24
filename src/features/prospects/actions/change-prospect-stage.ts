"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { getStageOrThrow } from "@/features/catalogs/queries/get-catalog-options";
import { runAction } from "@/lib/actions/run-action";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { changeProspectStageSchema } from "../schemas/change-stage-schema";
import { applyStageChange } from "../services/change-stage";

/** Moves a prospect to another pipeline stage (detail view, Kanban drag & drop). */
export async function changeProspectStage(input: unknown) {
  return runAction(
    {
      schema: changeProspectStageSchema,
      permission: "prospects:update",
      handler: async ({ input, ctx }) => {
        const toStage = await getStageOrThrow(ctx, input.stageId);
        const result = await db.transaction(async (tx) => {
          const prospect = await getProspectOrThrow(ctx, input.prospectId, tx);
          return applyStageChange(tx, ctx, prospect, toStage, {
            note: input.note ?? null,
            lostReason: input.lostReason ?? null,
          });
        });
        revalidatePath("/prospects");
        revalidatePath(`/prospects/${input.prospectId}`);
        revalidatePath("/pipeline");
        return { prospectId: input.prospectId, stageId: toStage.id, changed: result.changed };
      },
    },
    input,
  );
}
