"use server";

import { endOfDay } from "date-fns";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { notifications } from "@/db/schema/notifications";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { notify } from "@/features/notifications/services/notify";
import { OVERDUE_FOLLOW_UPS_HREF } from "@/features/notifications/services/overdue-notice";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";
import { inZone, tenantTimeZone } from "@/lib/utils/time-zone";

import { decideProspectExceptionSchema } from "../schemas/exception-schema";
import { exceptionAnswerKey, exceptionNoticeKey } from "../services/exception-notices";

/** Approve (valid for one prospect until the end of today, tenant time zone) or reject. */
export async function decideProspectException(input: unknown) {
  return runAction(
    {
      schema: decideProspectExceptionSchema,
      permission: "prospects:authorize_exception",
      handler: async ({ input, ctx }) => {
        const [request] = await db
          .select({
            id: prospectCreationExceptions.id,
            status: prospectCreationExceptions.status,
            sellerUserId: prospectCreationExceptions.sellerUserId,
            branchId: prospectCreationExceptions.branchId,
            sellerName: users.name,
          })
          .from(prospectCreationExceptions)
          .innerJoin(users, eq(users.id, prospectCreationExceptions.sellerUserId))
          .where(
            and(
              eq(prospectCreationExceptions.id, input.id),
              eq(prospectCreationExceptions.tenantId, ctx.tenantId),
            ),
          )
          .limit(1);
        // Out of scope ⇒ NOT_FOUND: a branch manager can't decide (or detect) another branch's.
        if (!request || !memberCoversBranch(ctx, request.branchId)) {
          throw AppError.notFound("Solicitud");
        }
        if (request.status !== "pending") {
          throw AppError.businessRule("La solicitud ya fue resuelta");
        }

        const approve = input.decision === "approve";
        const rejection = input.decision === "reject" ? input.reason : null;
        const now = new Date();
        const expiresAt = approve
          ? new Date(endOfDay(inZone(now, tenantTimeZone(ctx))).getTime())
          : null;

        await db.transaction(async (tx) => {
          const updated = await tx
            .update(prospectCreationExceptions)
            .set({
              status: approve ? "approved" : "rejected",
              decidedByUserId: ctx.userId,
              decidedAt: now,
              expiresAt,
            })
            .where(
              and(
                eq(prospectCreationExceptions.id, request.id),
                eq(prospectCreationExceptions.tenantId, ctx.tenantId),
                eq(prospectCreationExceptions.status, "pending"),
              ),
            )
            .returning({ id: prospectCreationExceptions.id });
          if (updated.length === 0) throw AppError.businessRule("La solicitud ya fue resuelta");

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: approve ? "prospect_exception.approved" : "prospect_exception.rejected",
            entityType: "prospect_exception",
            entityId: request.id,
            entityLabel: request.sellerName,
            branchId: request.branchId,
            metadata: { sellerUserId: request.sellerUserId, reason: rejection },
          });

          await notify(tx, ctx.tenantId, [
            {
              userId: request.sellerUserId,
              kind: approve ? "exception_approved" : "exception_rejected",
              title: approve
                ? "Autorizado: puedes registrar 1 prospecto hoy"
                : "Tu solicitud para registrar un prospecto fue rechazada",
              body: approve
                ? `Autorizó ${ctx.user.name}. La autorización vence al final del día.`
                : `Resolvió ${ctx.user.name}. Motivo: «${rejection}». Completa tus seguimientos vencidos para registrar prospectos.`,
              href: approve ? "/prospects/new" : OVERDUE_FOLLOW_UPS_HREF,
              dedupeKey: exceptionAnswerKey(request.id),
            },
          ]);

          // Every authorizer's copy of the request notice now says how it ended, and stops
          // asking for attention: nothing left to do, whoever decided it (49).
          await tx
            .update(notifications)
            .set({
              title: `${request.sellerName}: solicitud ${approve ? "autorizada" : "rechazada"}`,
              body: approve
                ? `Autorizó ${ctx.user.name}: 1 alta hasta las 23:59 de hoy.`
                : `Rechazó ${ctx.user.name}. Motivo: «${rejection}».`,
              readAt: sql`coalesce(${notifications.readAt}, ${now.toISOString()}::timestamptz)`,
            })
            .where(
              and(
                eq(notifications.tenantId, ctx.tenantId),
                eq(notifications.dedupeKey, exceptionNoticeKey(request.id)),
              ),
            );
        });

        revalidatePath("/authorizations");
        return { id: request.id };
      },
    },
    input,
  );
}
