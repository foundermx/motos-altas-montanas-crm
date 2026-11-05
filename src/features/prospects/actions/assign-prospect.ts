"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { blockedAssigneeAudit } from "@/features/prospect-exceptions/services/blocked-assignee";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getMemberNames } from "../queries/get-member-names";
import { reassignPendingFollowUps } from "@/features/follow-ups/services/reassign-pending-follow-ups";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { assignProspectSchema } from "../schemas/prospect-schema";

/** Changes (or clears) the seller responsible for a prospect. */
export async function assignProspect(input: unknown) {
  return runAction(
    {
      schema: assignProspectSchema,
      permission: "prospects:assign",
      handler: async ({ input, ctx }) => {
        const before = await getProspectOrThrow(ctx, input.id);
        if (before.assignedUserId === input.assignedUserId) return { id: input.id, changed: false };

        // Assignee must be assignable for the prospect's branch within the actor's scope.
        const to = input.assignedUserId
          ? await assertAssignable(ctx, input.assignedUserId, before.branchId)
          : null;
        const blockedAssignee = await blockedAssigneeAudit(ctx, to);
        const names = await getMemberNames(ctx, [before.assignedUserId]);
        const fromName = before.assignedUserId ? (names.get(before.assignedUserId) ?? null) : null;

        await db.transaction(async (tx) => {
          await tx
            .update(prospects)
            .set({ assignedUserId: input.assignedUserId })
            .where(and(eq(prospects.id, input.id), eq(prospects.tenantId, ctx.tenantId)));
          const movedFollowUps = await reassignPendingFollowUps(tx, ctx, {
            prospectId: input.id,
            fromUserId: before.assignedUserId,
            toUserId: input.assignedUserId,
          });
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.assigned",
            entityType: "prospect",
            entityId: input.id,
            entityLabel: fullName(before.firstName, before.lastName),
            branchId: before.branchId,
            changes: {
              assignedUser: { from: fromName, to: to?.name ?? null },
              ...blockedAssignee?.changes,
            },
            metadata: {
              ...blockedAssignee?.metadata,
              fromUserId: before.assignedUserId,
              toUserId: input.assignedUserId,
              movedFollowUps,
            },
          });
        });

        revalidatePath("/prospects");
        revalidatePath(`/prospects/${input.id}`);
        revalidatePath("/pipeline");
        return { id: input.id, changed: true };
      },
    },
    input,
  );
}
