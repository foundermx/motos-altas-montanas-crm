"use server";

import { APIError } from "better-auth";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { isIdentityOwnedByTenant } from "../queries/identity-ownership";
import { getBranchOrThrow } from "@/features/branches/queries/get-branches";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { auth } from "@/lib/auth/auth";
import { AppError } from "@/lib/errors/app-error";

import { createUserSchema } from "../schemas/user-schema";
import { assertCanManageUsers, assertRoleAssignment } from "../services/membership-rules";

/**
 * Creates a member of the current tenant.
 *  - New identity: `auth.api.signUpEmail` (server-side, `autoSignIn: false`) + membership.
 *    The admin-chosen password is generic by nature, so the identity is flagged
 *    `mustChangePassword` and the app shell forces a change on the first sign-in.
 *    If the membership insert fails the fresh user is deleted (compensation).
 *  - Existing identity without memberships elsewhere (e.g. removed and re-added): only the
 *    membership is created; the password is ignored.
 *  - Identity that belongs to another tenant ⇒ opaque CONFLICT (see identity-ownership.ts).
 *  - Already a member of this tenant ⇒ CONFLICT.
 */
export async function createUser(input: unknown) {
  return runAction(
    {
      schema: createUserSchema,
      permission: "users:view",
      handler: async ({ input, ctx }) => {
        assertCanManageUsers(ctx);
        const assignment = assertRoleAssignment(ctx, input);
        if (assignment.branchId) {
          const branch = await getBranchOrThrow(ctx, assignment.branchId);
          if (!branch.isActive) {
            throw AppError.validation("Sucursal inactiva", {
              branchId: ["La sucursal está inactiva"],
            });
          }
        }

        const existing = await db.query.users.findFirst({
          columns: { id: true, name: true },
          where: eq(users.email, input.email),
        });

        let userId: string;
        let createdIdentity = false;
        let displayName = input.name;

        if (existing) {
          const member = await db.query.memberships.findFirst({
            columns: { id: true },
            where: and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, existing.id)),
          });
          if (member) {
            throw AppError.conflict("Ya existe un usuario con ese correo en la organización");
          }
          // Identities that belong to another tenant are never attached from here (account
          // takeover vector). The message is deliberately opaque about other organizations.
          if (!(await isIdentityOwnedByTenant(ctx, existing.id))) {
            throw AppError.conflict(
              "Ese correo no está disponible. Usa otro correo o contacta a soporte.",
            );
          }
          userId = existing.id;
          displayName = existing.name;
        } else {
          try {
            const res = await auth.api.signUpEmail({
              body: { name: input.name, email: input.email, password: input.password },
            });
            userId = res.user.id;
            createdIdentity = true;
          } catch (error) {
            if (error instanceof APIError) {
              if (error.status === "UNPROCESSABLE_ENTITY") {
                throw AppError.conflict("Ya existe un usuario con ese correo");
              }
              const message = error.body?.message ?? "No se pudo crear el usuario";
              const isPasswordIssue = Boolean(error.body?.code?.includes("PASSWORD"));
              throw AppError.validation(
                message,
                isPasswordIssue ? { password: [message] } : undefined,
              );
            }
            throw error;
          }
        }

        let membershipId: string;
        try {
          membershipId = await db.transaction(async (tx) => {
            const [row] = await tx
              .insert(memberships)
              .values({
                tenantId: ctx.tenantId,
                userId,
                role: assignment.role,
                branchId: assignment.branchId,
                isActive: true,
              })
              .returning({ id: memberships.id });
            if (!row) throw new Error("insert returned no row");
            if (createdIdentity) {
              await tx.update(users).set({ mustChangePassword: true }).where(eq(users.id, userId));
            }
            await recordActivity(tx, {
              tenantId: ctx.tenantId,
              actorUserId: ctx.userId,
              action: "user.created",
              entityType: "user",
              entityId: userId,
              entityLabel: displayName,
              branchId: assignment.branchId,
              metadata: {
                role: assignment.role,
                branchId: assignment.branchId,
                membershipId: row.id,
                existingIdentity: !createdIdentity,
              },
            });
            return row.id;
          });
        } catch (error) {
          if (createdIdentity) {
            // Compensation: never leave an orphan identity without membership.
            const authCtx = await auth.$context;
            await authCtx.internalAdapter.deleteUser(userId).catch((e: unknown) => {
              console.error("[create-user] compensation failed", e);
            });
          }
          throw error;
        }

        revalidatePath("/users");
        revalidatePath("/branches");
        return { id: membershipId };
      },
    },
    input,
  );
}
