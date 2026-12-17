"use server";

import { markPasswordTemporary } from "@/lib/auth/set-user-password";
import { APIError } from "better-auth";

import { db } from "@/db/client";
import { runPublicAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { auth } from "@/lib/auth/auth";

import { findResetEligibleUser } from "../queries/password-reset";
import { resetPasswordWithCodeSchema } from "../schemas/password-reset-schema";
import { passwordResetErrorFromCode } from "../services/password-reset-errors";

/**
 * Step 3: sets the new password. Better Auth verifies and consumes the code, rehashes the
 * password and revokes every session (`revokeSessionsOnPasswordReset`). Audited as the user's
 * own password change in each tenant where they are active. The password is never logged.
 */
export async function resetPasswordWithCode(input: unknown) {
  return runPublicAction(
    {
      schema: resetPasswordWithCodeSchema,
      handler: async ({ email, code, password }) => {
        try {
          await auth.api.resetPasswordEmailOTP({ body: { email, otp: code, password } });
        } catch (error) {
          if (error instanceof APIError) throw passwordResetErrorFromCode(error.body?.code);
          throw error;
        }

        const user = await findResetEligibleUser(email);
        if (user) {
          await markPasswordTemporary(user.userId, false); // their own password now
          await db.transaction(async (tx) => {
            for (const m of user.memberships) {
              await recordActivity(tx, {
                tenantId: m.tenantId,
                actorUserId: user.userId,
                action: "user.password_changed",
                entityType: "user",
                entityId: user.userId,
                entityLabel: user.name,
                branchId: m.branchId,
                metadata: { membershipId: m.membershipId, self: true, method: "email_code" },
              });
            }
          });
        }
        return { email };
      },
    },
    input,
  );
}
