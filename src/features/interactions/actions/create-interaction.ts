"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { revalidateFollowUpPaths } from "@/features/follow-ups/services/revalidate";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import {
  createInteractionSchema,
  earliestInteractionAt,
  interactionRangeMessage,
} from "../schemas/interaction-schema";
import { prepareContact, writeContact } from "../services/log-contact";

/**
 * Logs an interaction with a prospect. The actor is always the author (`userId = ctx.userId`).
 * With `stageId` (the outcome's "Lleva a la etapa", kept checked in the form) the prospect moves
 * to that stage, and with `nextFollowUp` the next step is scheduled, all in one transaction.
 */
export async function createInteraction(input: unknown) {
  return runAction(
    {
      schema: createInteractionSchema,
      permission: "interactions:create",
      handler: async ({ input, ctx }) => {
        const prospect = await getProspectOrThrow(ctx, input.prospectId);
        const timeZone = tenantTimeZone(ctx);
        const earliest = earliestInteractionAt(prospect.createdAt, timeZone);
        if (input.occurredAt < earliest) {
          const message = interactionRangeMessage(earliest, timeZone);
          throw AppError.validation(message, { occurredAt: [message] });
        }
        const contact = await prepareContact(ctx, prospect, input, new Date());
        const id = await db.transaction((tx) =>
          writeContact(tx, ctx, prospect, contact, {
            occurredAt: input.occurredAt,
            notes: input.notes ?? null,
          }),
        );

        revalidatePath(`/prospects/${prospect.id}`);
        revalidatePath("/prospects");
        if (contact.move) revalidatePath("/pipeline");
        if (contact.next) revalidateFollowUpPaths(prospect.id);
        return { id };
      },
    },
    input,
  );
}
