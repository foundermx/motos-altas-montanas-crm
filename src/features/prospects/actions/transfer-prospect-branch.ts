"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { AppError } from "@/lib/errors/app-error";
import { canAccessBranch } from "@/lib/permissions/scope";
import { fullName } from "@/lib/utils/format";

import { getMemberNames } from "../queries/get-member-names";
import { reassignPendingFollowUps } from "@/features/follow-ups/services/reassign-pending-follow-ups";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { transferProspectBranchSchema } from "../schemas/prospect-schema";

/**
 * Moves a prospect to another branch. The assignee is cleared unless a member assignable
 * for the *new* branch is provided.
 */
export async function transferProspectBranch(input: unknown) {
  return runAction(
    {
      schema: transferProspectBranchSchema,
      permission: "prospects:transfer_branch",
      handler: async ({ input, ctx }) => {
        const before = await getProspectOrThrow(ctx, input.id);
        if (!canAccessBranch(ctx, input.branchId)) throw AppError.notFound("Sucursal");

        const branchOptions = await getBranchOptions(ctx);
        const fromBranch = branchOptions.find((b) => b.id === before.branchId);
        const toBranch = branchOptions.find((b) => b.id === input.branchId);
        if (!toBranch) {
          throw AppError.validation("Sucursal inválida", {
            branchId: ["Sucursal inválida o inactiva"],
          });
        }
        if (before.branchId === input.branchId) {
          throw AppError.businessRule("El prospecto ya pertenece a esa sucursal");
        }

        const assignee = input.assignedUserId
          ? await assertAssignable(ctx, input.assignedUserId, input.branchId)
          : null;
        const names = await getMemberNames(ctx, [before.assignedUserId]);
        const fromAssignee = before.assignedUserId
          ? (names.get(before.assignedUserId) ?? null)
          : null;

        await db.transaction(async (tx) => {
          await tx
            .update(prospects)
            .set({ branchId: input.branchId, assignedUserId: assignee?.id ?? null })
            .where(and(eq(prospects.id, input.id), eq(prospects.tenantId, ctx.tenantId)));
          const movedFollowUps = await reassignPendingFollowUps(tx, ctx, {
            prospectId: input.id,
            fromUserId: before.assignedUserId,
            toUserId: assignee?.id ?? null,
          });
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.branch_changed",
            entityType: "prospect",
            entityId: input.id,
            entityLabel: fullName(before.firstName, before.lastName),
            branchId: input.branchId,
            changes: {
              branch: { from: fromBranch?.name ?? before.branchId, to: toBranch.name },
              assignedUser: { from: fromAssignee, to: assignee?.name ?? null },
            },
            metadata: {
              fromBranchId: before.branchId,
              toBranchId: input.branchId,
              fromUserId: before.assignedUserId,
              toUserId: assignee?.id ?? null,
              movedFollowUps,
            },
          });
        });

        revalidatePath("/prospects");
        revalidatePath(`/prospects/${input.id}`);
        revalidatePath("/pipeline");
        return { id: input.id };
      },
    },
    input,
  );
}
