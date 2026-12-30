"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { runAction } from "@/lib/actions/run-action";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { assignProspectsSchema } from "../schemas/prospect-schema";
import { prepareAssignment, writeAssignment } from "../services/assign-leads";

/**
 * Gives leads to a seller: one from its page, or the ones checked in the list ("Reasignar a…").
 * All or nothing, and every lead goes through the same scope check as one by one, so an id out of
 * scope fails the whole request with NOT_FOUND.
 */
export async function assignProspects(input: unknown) {
  return runAction(
    {
      schema: assignProspectsSchema,
      permission: "prospects:assign",
      handler: async ({ input, ctx }) => {
        const leads = await Promise.all(
          [...new Set(input.ids)].map((id) => getProspectOrThrow(ctx, id)),
        );
        const changing = leads.filter((p) => p.assignedUserId !== input.assignedUserId);
        if (changing.length > 0) {
          const assignment = await prepareAssignment(ctx, changing, input.assignedUserId);
          await db.transaction(async (tx) => {
            for (const lead of changing) await writeAssignment(tx, ctx, lead, assignment);
          });
          revalidatePath("/prospects");
          revalidatePath("/pipeline");
          revalidatePath("/free-prospects");
          if (leads.length === 1) revalidatePath(`/prospects/${leads[0]?.id}`);
        }
        return { changed: changing.length };
      },
    },
    input,
  );
}
