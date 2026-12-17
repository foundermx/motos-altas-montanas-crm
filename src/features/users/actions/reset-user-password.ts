"use server";

import { db } from "@/db/client";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { revokeUserSessions } from "@/lib/auth/revoke-user-sessions";
import { setUserPassword } from "@/lib/auth/set-user-password";

import { getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { assertIdentityOwnedByTenant } from "../queries/identity-ownership";
import { resetPasswordSchema } from "../schemas/user-schema";
import { assertCanManageMembership, assertCanManageUsers } from "../services/membership-rules";

/**
 * Administrative password reset (no current-password check). Admins may reset anyone in the
 * tenant (themselves included); branch managers only sellers of their branch. Every other
 * session of the user is revoked. The password is never logged.
 */
export async function resetUserPassword(input: unknown) {
  return runAction(
    {
      schema: resetPasswordSchema,
      permission: "users:view",
      handler: async ({ input, ctx }) => {
        assertCanManageUsers(ctx);
        const target = await getMembershipOrThrow(ctx, input.id);
        assertCanManageMembership(ctx, target, { allowSelf: true });
        if (target.userId !== ctx.userId) await assertIdentityOwnedByTenant(ctx, target.userId);

        await setUserPassword(target.userId, input.password, {
          temporary: target.userId !== ctx.userId,
        });
        // Resetting your own password keeps the current session (like a regular password change).
        if (target.userId !== ctx.userId) await revokeUserSessions(target.userId);

        await recordActivity(db, {
          tenantId: ctx.tenantId,
          actorUserId: ctx.userId,
          action: "user.password_reset",
          entityType: "user",
          entityId: target.userId,
          entityLabel: target.name,
          branchId: target.branchId,
          metadata: { membershipId: target.id },
        });

        return { id: target.id };
      },
    },
    input,
  );
}
