"use server";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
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
 * session of the user is revoked and, since the actor knows the new password, the user is
 * forced to pick their own on the next sign-in. The password is never logged.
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

        const isSelf = target.userId === ctx.userId;
        await setUserPassword(target.userId, input.password);
        // Resetting your own password keeps the current session (like a regular password change).
        if (!isSelf) await revokeUserSessions(target.userId);

        await db.transaction(async (tx) => {
          if (!isSelf) {
            await tx
              .update(users)
              .set({ mustChangePassword: true })
              .where(eq(users.id, target.userId));
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.password_reset",
            entityType: "user",
            entityId: target.userId,
            entityLabel: target.name,
            branchId: target.branchId,
            metadata: { membershipId: target.id, mustChangePassword: !isSelf },
          });
        });

        return { id: target.id };
      },
    },
    input,
  );
}
