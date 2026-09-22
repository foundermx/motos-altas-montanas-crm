"use server";

import { APIError } from "better-auth";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { auth } from "@/lib/auth/auth";
import { AppError } from "@/lib/errors/app-error";

import { changePasswordSchema } from "../schemas/profile-schema";

/**
 * Self-service password change: Better Auth verifies the current password and rehashes the
 * new one. Every other session of the user is revoked; the current one is rotated (new cookie)
 * so the actor stays signed in. Also clears `mustChangePassword` (admin-chosen password
 * replaced by the user's own). Passwords are never logged.
 */
export async function changePassword(input: unknown) {
  return runAction(
    {
      schema: changePasswordSchema,
      handler: async ({ input, ctx }) => {
        try {
          await auth.api.changePassword({
            body: {
              currentPassword: input.currentPassword,
              newPassword: input.newPassword,
              revokeOtherSessions: true,
            },
            headers: await headers(),
          });
        } catch (error) {
          if (error instanceof APIError) {
            if (error.body?.code === "INVALID_PASSWORD") {
              throw AppError.validation("La contraseña actual no es correcta", {
                currentPassword: ["La contraseña actual no es correcta"],
              });
            }
            const message = error.body?.message ?? "No se pudo cambiar la contraseña";
            const isPasswordIssue = Boolean(error.body?.code?.includes("PASSWORD"));
            throw AppError.validation(
              message,
              isPasswordIssue ? { newPassword: [message] } : undefined,
            );
          }
          throw error;
        }

        await db.transaction(async (tx) => {
          if (ctx.user.mustChangePassword) {
            await tx
              .update(users)
              .set({ mustChangePassword: false })
              .where(eq(users.id, ctx.userId));
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.password_changed",
            entityType: "user",
            entityId: ctx.userId,
            entityLabel: ctx.user.name,
            branchId: ctx.branchId,
            metadata: {
              membershipId: ctx.membershipId,
              self: true,
              forced: ctx.user.mustChangePassword,
            },
          });
        });

        return { id: ctx.userId };
      },
    },
    input,
  );
}
