"use server";

import { db } from "@/db/client";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";

import { getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { assertIdentityOwnedByTenant } from "../queries/identity-ownership";
import { memberIdSchema } from "../schemas/user-schema";
import { createInviteLink } from "../services/invites";
import { assertCanManageMembership, assertCanManageUsers } from "../services/membership-rules";

/**
 * New invitation link for someone who has not set their password (lost, expired…). Whoever holds it
 * sets that password, so it needs the same authority as resetting one, and it is audited.
 */
export async function createInvite(input: unknown) {
  return runAction(
    {
      schema: memberIdSchema,
      permission: "users:view",
      handler: async ({ input, ctx }) => {
        assertCanManageUsers(ctx);
        const target = await getMembershipOrThrow(ctx, input.id);
        assertCanManageMembership(ctx, target);
        if (!target.isActive) {
          throw AppError.businessRule("Reactiva al usuario antes de invitarlo");
        }
        await assertIdentityOwnedByTenant(ctx, target.userId);
        const url = await createInviteLink(target.userId);
        await recordActivity(db, {
          tenantId: ctx.tenantId,
          actorUserId: ctx.userId,
          action: "user.invited",
          entityType: "user",
          entityId: target.userId,
          entityLabel: target.name,
          branchId: target.branchId,
          metadata: { membershipId: target.id },
        });
        return { url };
      },
    },
    input,
  );
}
