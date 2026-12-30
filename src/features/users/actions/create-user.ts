"use server";

import { APIError } from "better-auth";
import { and, eq, isNotNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { isIdentityOwnedByTenant } from "../queries/identity-ownership";
import { getBranchOrThrow } from "@/features/branches/queries/get-branches";
import { can } from "@/lib/permissions/can";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { auth } from "@/lib/auth/auth";
import { AppError } from "@/lib/errors/app-error";

import { createUserSchema } from "../schemas/user-schema";
import { assertCanManageUsers, assertRoleAssignment } from "../services/membership-rules";
import { newInviteToken } from "../services/invite-token";
import { createInviteLink } from "../services/invites";
import { detachFreeLeadFollowUps } from "../services/transfer-user-work";
import { sendWelcomeEmail } from "../services/welcome-email";

/**
 * Creates a member of the current tenant.
 *  - New identity: `auth.api.signUpEmail` (server-side, `autoSignIn: false`) + membership.
 *    If the membership insert fails the fresh user is deleted (compensation).
 *  - Existing identity without memberships elsewhere (e.g. removed and re-added): only the
 *    membership is created; they keep their password.
 *  - Identity that belongs to another tenant ⇒ opaque CONFLICT (see identity-ownership.ts).
 *  - Dismissed member of this tenant: their membership comes back with the new role/branch (only
 *    `users:remove`, so a branch manager can't undo a dismissal). They keep their password.
 *  - Already a member of this tenant ⇒ CONFLICT.
 * A new person gets an invitation link to set their own password, by email and back to the UI so
 * whoever adds them can also send it by WhatsApp. A failed email never undoes the user.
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
        let dismissedId: string | null = null;

        if (existing) {
          const member = await db.query.memberships.findFirst({
            columns: { id: true, removedAt: true },
            where: and(eq(memberships.tenantId, ctx.tenantId), eq(memberships.userId, existing.id)),
          });
          if (member?.removedAt) {
            if (!can(ctx, "users:remove")) {
              throw AppError.conflict(
                "Esa persona fue despedida; solo un administrador puede volver a darla de alta",
              );
            }
            dismissedId = member.id;
          } else if (member) {
            throw AppError.conflict("Ya existe un usuario con ese correo en la organización");
          }
          // Identities that belong to another tenant are never attached from here (account
          // takeover vector). The message is deliberately opaque about other organizations.
          if (!dismissedId && !(await isIdentityOwnedByTenant(ctx, existing.id))) {
            throw AppError.conflict(
              "Ese correo no está disponible. Usa otro correo o contacta a soporte.",
            );
          }
          userId = existing.id;
          displayName = existing.name;
        } else {
          try {
            const res = await auth.api.signUpEmail({
              // Nobody knows this one: the person sets theirs from the invitation.
              body: { name: input.name, email: input.email, password: newInviteToken() },
            });
            userId = res.user.id;
            createdIdentity = true;
          } catch (error) {
            if (error instanceof APIError) {
              if (error.status === "UNPROCESSABLE_ENTITY") {
                throw AppError.conflict("Ya existe un usuario con ese correo");
              }
              throw AppError.validation(error.body?.message ?? "No se pudo crear el usuario");
            }
            throw error;
          }
        }

        let membershipId: string;
        try {
          membershipId = await db.transaction(async (tx) => {
            const fields = {
              role: assignment.role,
              branchId: assignment.branchId,
              whatsappPhone: input.whatsappPhone ?? null,
              isActive: true,
            };
            const [row] = dismissedId
              ? await tx
                  .update(memberships)
                  .set({ ...fields, removedAt: null })
                  .where(
                    and(
                      eq(memberships.id, dismissedId),
                      eq(memberships.tenantId, ctx.tenantId),
                      isNotNull(memberships.removedAt),
                    ),
                  )
                  .returning({ id: memberships.id })
              : await tx
                  .insert(memberships)
                  .values({ tenantId: ctx.tenantId, userId, ...fields })
                  .returning({ id: memberships.id });
            if (dismissedId) await detachFreeLeadFollowUps(tx, ctx, userId);
            if (!row) throw AppError.conflict("Ya existe un usuario con ese correo");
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
                ...(dismissedId ? { rehired: true } : {}),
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

        // A returning identity keeps its password: it gets the sign-in page, not an invitation.
        const inviteUrl = createdIdentity ? await createInviteLink(userId) : null;
        const welcomeEmailSent = await sendWelcomeEmail({
          to: input.email,
          name: displayName,
          tenantName: ctx.tenant.name,
          inviteUrl,
        });

        revalidatePath("/users");
        revalidatePath("/branches");
        return { id: membershipId, welcomeEmailSent, inviteUrl };
      },
    },
    input,
  );
}
