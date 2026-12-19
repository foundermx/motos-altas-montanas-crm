"use server";

import { and, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { notifications } from "@/db/schema/notifications";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { memberCoversBranch } from "@/lib/permissions/scope";

import { undoProspectExceptionSchema, UNDO_APPROVAL_WINDOW_MS } from "../schemas/exception-schema";
import {
  exceptionAnswerKey,
  exceptionNoticeKey,
  exceptionRequestNotice,
} from "../services/exception-notices";

const TOO_LATE = "Ya no se puede deshacer: la autorización ya se usó o pasó el tiempo";

/**
 * "Deshacer" right after approving (there is no confirmation dialog): the request goes back to
 * pending. Only whoever approved it, within a short window, and never once it was used.
 */
export async function undoProspectExceptionApproval(input: unknown) {
  return runAction(
    {
      schema: undoProspectExceptionSchema,
      permission: "prospects:authorize_exception",
      handler: async ({ input, ctx }) => {
        const t = prospectCreationExceptions;
        const [request] = await db
          .select({
            id: t.id,
            sellerUserId: t.sellerUserId,
            branchId: t.branchId,
            reason: t.reason,
            overdue: t.overdueCount,
            sellerName: users.name,
            branchName: branches.name,
          })
          .from(t)
          .innerJoin(users, eq(users.id, t.sellerUserId))
          .leftJoin(branches, eq(branches.id, t.branchId))
          .where(and(eq(t.id, input.id), eq(t.tenantId, ctx.tenantId)))
          .limit(1);
        if (!request || !memberCoversBranch(ctx, request.branchId)) {
          throw AppError.notFound("Solicitud");
        }

        await db.transaction(async (tx) => {
          const updated = await tx
            .update(t)
            .set({ status: "pending", decidedByUserId: null, decidedAt: null, expiresAt: null })
            .where(
              and(
                eq(t.id, request.id),
                eq(t.tenantId, ctx.tenantId),
                eq(t.status, "approved"),
                eq(t.decidedByUserId, ctx.userId),
                gt(t.decidedAt, new Date(Date.now() - UNDO_APPROVAL_WINDOW_MS)),
              ),
            )
            .returning({ id: t.id });
          if (updated.length === 0) throw AppError.businessRule(TOO_LATE);

          await tx
            .delete(notifications)
            .where(
              and(
                eq(notifications.tenantId, ctx.tenantId),
                eq(notifications.dedupeKey, exceptionAnswerKey(request.id)),
              ),
            );
          await tx
            .update(notifications)
            .set({ ...exceptionRequestNotice(request), readAt: null })
            .where(
              and(
                eq(notifications.tenantId, ctx.tenantId),
                eq(notifications.dedupeKey, exceptionNoticeKey(request.id)),
              ),
            );
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect_exception.approval_undone",
            entityType: "prospect_exception",
            entityId: request.id,
            entityLabel: request.sellerName,
            branchId: request.branchId,
            metadata: { sellerUserId: request.sellerUserId },
          });
        });

        revalidatePath("/authorizations");
        return { id: request.id };
      },
    },
    input,
  );
}
