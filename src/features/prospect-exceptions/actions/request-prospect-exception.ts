"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { membersWithPermission, notify } from "@/features/notifications/services/notify";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";

import { requestProspectExceptionSchema } from "../schemas/exception-schema";
import { exceptionNoticeKey, getCreationGate } from "../services/creation-gate";

/**
 * A seller blocked by overdue follow-ups asks to register one prospect. Whoever can authorize it
 * gets a notification: admins, supervisors and the managers of the seller's branch.
 */
export async function requestProspectException(input: unknown) {
  return runAction(
    {
      schema: requestProspectExceptionSchema,
      permission: "prospects:create",
      handler: async ({ input, ctx }) => {
        const gate = await getCreationGate(ctx);
        if (gate.kind === "open") {
          throw AppError.businessRule(
            "No tienes seguimientos vencidos; puedes registrar el prospecto",
          );
        }
        if (gate.kind === "exception") {
          throw AppError.businessRule(
            "Ya tienes una autorización vigente para registrar un prospecto",
          );
        }
        if (gate.pendingRequest) {
          throw AppError.conflict("Ya enviaste una solicitud; espera a que la autoricen");
        }

        const members = await membersWithPermission(ctx.tenantId, "prospects:authorize_exception");
        const authorizers = members.filter(
          (m) => m.userId !== ctx.userId && memberCoversBranch(m, ctx.branchId),
        );

        const pendingLabel =
          gate.overdue === 1 ? "1 seguimiento vencido" : `${gate.overdue} seguimientos vencidos`;

        const row = await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(prospectCreationExceptions)
            .values({
              tenantId: ctx.tenantId,
              sellerUserId: ctx.userId,
              branchId: ctx.branchId,
              reason: input.reason,
              overdueCount: gate.overdue,
            })
            .returning({ id: prospectCreationExceptions.id });
          if (!created) throw new Error("insert returned no row");

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect_exception.requested",
            entityType: "prospect_exception",
            entityId: created.id,
            entityLabel: ctx.user.name,
            branchId: ctx.branchId,
            metadata: { overdueCount: gate.overdue, reason: input.reason },
          });

          await notify(
            tx,
            ctx.tenantId,
            authorizers.map((m) => ({
              userId: m.userId,
              kind: "exception_requested" as const,
              title: `${ctx.user.name} solicita registrar un prospecto`,
              body: `Tiene ${pendingLabel}${ctx.branchName ? ` (${ctx.branchName})` : ""}. Motivo: ${input.reason}`,
              href: "/authorizations",
              dedupeKey: exceptionNoticeKey(created.id),
            })),
          );
          return created;
        });

        revalidatePath("/prospects/new");
        revalidatePath("/authorizations");
        return { id: row.id };
      },
    },
    input,
  );
}
