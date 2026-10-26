"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { formatDate, fullName } from "@/lib/utils/format";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { prospectLastActivityAt } from "../queries/prospect-activity";
import { deleteProspectSchema } from "../schemas/prospect-schema";
import {
  canDeleteProspectNow,
  manualDeleteAvailableAt,
  tenantProspectDeleteAfterMonths,
} from "../services/prospect-retention";

/**
 * Soft delete by a manager (`prospects:delete`; sellers never delete). Only allowed once the
 * prospect has been inactive for the tenant's minimum period, so a lead the seller is still
 * waiting on cannot be wiped. The row stays for audit and the "deleted per month" report.
 */
export async function deleteProspect(input: unknown) {
  return runAction(
    {
      schema: deleteProspectSchema,
      permission: "prospects:delete",
      handler: async ({ input, ctx }) => {
        const before = await getProspectOrThrow(ctx, input.id);
        const [activity] = await db
          .select({ lastActivityAt: prospectLastActivityAt })
          .from(prospects)
          .where(and(eq(prospects.id, input.id), eq(prospects.tenantId, ctx.tenantId)));
        const lastActivityAt = new Date(activity?.lastActivityAt ?? before.updatedAt);
        const months = tenantProspectDeleteAfterMonths(ctx.tenant.settings);
        const now = new Date();
        if (!canDeleteProspectNow(lastActivityAt, months, now)) {
          throw AppError.businessRule(
            `Solo se puede eliminar tras ${months === 1 ? "1 mes" : `${months} meses`} sin actividad (disponible a partir del ${formatDate(manualDeleteAvailableAt(lastActivityAt, months))})`,
          );
        }

        await db.transaction(async (tx) => {
          await tx
            .update(prospects)
            .set({ deletedAt: now, deletionReason: "manual", deletedByUserId: ctx.userId })
            .where(and(eq(prospects.id, input.id), eq(prospects.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.deleted",
            entityType: "prospect",
            entityId: input.id,
            entityLabel: fullName(before.firstName, before.lastName),
            branchId: before.branchId,
            metadata: { reason: "manual", folio: before.folio },
          });
        });
        revalidatePath("/prospects");
        revalidatePath("/pipeline");
        revalidatePath("/follow-ups");
        return { id: input.id };
      },
    },
    input,
  );
}
