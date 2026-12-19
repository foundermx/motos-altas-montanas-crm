"use server";

import { format } from "date-fns";

import { db } from "@/db/client";
import { notify } from "@/features/notifications/services/notify";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { getDataScope } from "@/lib/permissions/scope";
import { formatDayTime, fullName } from "@/lib/utils/format";
import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { followUpIdSchema } from "../schemas/follow-up-schema";

/**
 * "Recordar al vendedor": a manager nudges whoever has the follow-up instead of completing it for
 * them (decision 2026-12-19). One notice per follow-up and day, whoever sends it.
 */
export async function remindFollowUp(input: unknown) {
  return runAction(
    {
      schema: followUpIdSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        if (getDataScope(ctx).kind === "own") {
          throw AppError.forbidden("Solo un gerente puede enviar recordatorios");
        }
        const { followUp, prospect } = await getFollowUpOrThrow(ctx, input.id);
        if (followUp.status !== "pending") {
          throw AppError.businessRule("El seguimiento ya no está pendiente");
        }
        if (followUp.assignedUserId === ctx.userId) {
          throw AppError.businessRule("Este seguimiento es tuyo");
        }
        const now = new Date();
        const overdue = followUp.dueAt < now;
        const sent = await notify(db, ctx.tenantId, [
          {
            userId: followUp.assignedUserId,
            kind: "follow_up_reminder",
            title: `${ctx.user.name} te recuerda: ${followUp.title}`.slice(0, 160),
            body: `${fullName(prospect.firstName, prospect.lastName)} · ${overdue ? "venció" : "vence"} el ${formatDayTime(followUp.dueAt)}`,
            href: `/follow-ups${overdue ? "?status=overdue" : ""}`,
            dedupeKey: `follow-up-reminder:${followUp.id}:${format(inZone(now, tenantTimeZone(ctx)), "yyyy-MM-dd")}`,
          },
        ]);
        return { sent: sent.length > 0 };
      },
    },
    input,
  );
}
