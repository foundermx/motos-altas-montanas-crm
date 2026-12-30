"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { notifications } from "@/db/schema/notifications";
import { prospectDuplicateRequests } from "@/db/schema/prospect-duplicate-requests";
import { prospects } from "@/db/schema/prospects";
import { notify } from "@/features/notifications/services/notify";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";

import { decideDuplicateRequestSchema } from "../schemas/duplicate-request-schema";
import {
  canAgreeOnDuplicate,
  DUPLICATE_REQUESTED_KIND,
  duplicateNoticeKey,
} from "../services/duplicate-rules";

/**
 * «Llegamos a un acuerdo» (the seller may register that phone once) or reject (the original seller
 * keeps the client). Only an authorizer who covers the ORIGINAL lead's current branch decides; the
 * manager of the requester's branch sees it but can't.
 */
export async function decideDuplicateRequest(input: unknown) {
  return runAction(
    {
      schema: decideDuplicateRequestSchema,
      permission: "prospects:authorize_exception",
      handler: async ({ input, ctx }) => {
        const t = prospectDuplicateRequests;
        const [request] = await db
          .select({
            id: t.id,
            status: t.status,
            sellerUserId: t.sellerUserId,
            branchId: t.branchId,
            phone: t.phone,
            sellerName: users.name,
            existingId: prospects.id,
            existingBranchId: prospects.branchId,
            existingBranchName: branches.name,
            existingFirstName: prospects.firstName,
            existingLastName: prospects.lastName,
          })
          .from(t)
          .innerJoin(users, eq(users.id, t.sellerUserId))
          .innerJoin(
            prospects,
            and(eq(prospects.tenantId, t.tenantId), eq(prospects.id, t.existingProspectId)),
          )
          .innerJoin(branches, eq(branches.id, prospects.branchId))
          .where(and(eq(t.id, input.id), eq(t.tenantId, ctx.tenantId)))
          .limit(1);
        // Outside both branches ⇒ NOT_FOUND: a branch manager can't detect another branch's.
        if (
          !request ||
          (!memberCoversBranch(ctx, request.existingBranchId) &&
            !memberCoversBranch(ctx, request.branchId))
        ) {
          throw AppError.notFound("Solicitud");
        }
        if (!canAgreeOnDuplicate(ctx, request.existingBranchId)) {
          throw AppError.businessRule(
            `Lo autoriza el gerente de ${request.existingBranchName}, el Director o el Supervisor`,
          );
        }
        if (request.sellerUserId === ctx.userId) {
          throw AppError.businessRule("No puedes resolver tu propia solicitud");
        }
        if (request.status !== "pending") {
          throw AppError.businessRule("La solicitud ya fue resuelta");
        }

        const approve = input.decision === "approve";
        const now = new Date();
        const existingName = fullName(request.existingFirstName, request.existingLastName);

        await db.transaction(async (tx) => {
          const updated = await tx
            .update(t)
            .set({
              status: approve ? "approved" : "rejected",
              decidedByUserId: ctx.userId,
              decidedAt: now,
            })
            .where(and(eq(t.id, request.id), eq(t.tenantId, ctx.tenantId), eq(t.status, "pending")))
            .returning({ id: t.id });
          if (updated.length === 0) throw AppError.businessRule("La solicitud ya fue resuelta");

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: approve ? "prospect.duplicate_approved" : "prospect.duplicate_rejected",
            entityType: "prospect",
            entityId: request.existingId,
            entityLabel: existingName,
            branchId: request.existingBranchId,
            metadata: {
              requestId: request.id,
              sellerUserId: request.sellerUserId,
              sellerName: request.sellerName,
              phone: request.phone,
            },
          });

          // Every authorizer's copy of the notice now says how it ended; read for the decider.
          await tx
            .update(notifications)
            .set({
              title: `${request.sellerName}: cliente repetido ${approve ? "autorizado" : "rechazado"}`,
              body: approve
                ? `Llegaron a un acuerdo (${ctx.user.name}): puede registrar el tel. ${request.phone}.`
                : `Rechazó ${ctx.user.name}: el tel. ${request.phone} sigue con el otro vendedor.`,
              readAt: sql`case when ${notifications.userId} = ${ctx.userId}
                then coalesce(${notifications.readAt}, ${now.toISOString()}::timestamptz)
                else ${notifications.readAt} end`,
            })
            .where(
              and(
                eq(notifications.tenantId, ctx.tenantId),
                eq(notifications.kind, DUPLICATE_REQUESTED_KIND),
                eq(notifications.dedupeKey, duplicateNoticeKey(request.id)),
              ),
            );

          await notify(tx, ctx.tenantId, [
            {
              userId: request.sellerUserId,
              kind: approve ? "duplicate_approved" : "duplicate_rejected",
              title: approve
                ? "Llegaron a un acuerdo: ya puedes registrar al cliente"
                : "No se autorizó registrar al cliente",
              body: approve
                ? `Tel. ${request.phone}. Autorizó ${ctx.user.name}.`
                : `Tel. ${request.phone}: sigue con el otro vendedor. Resolvió ${ctx.user.name}.`,
              href: approve ? "/prospects/new" : null,
            },
          ]);
        });

        revalidatePath("/authorizations");
        return { id: request.id };
      },
    },
    input,
  );
}
