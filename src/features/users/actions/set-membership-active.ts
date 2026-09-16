"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { revokeUserSessions } from "@/lib/auth/revoke-user-sessions";
import { AppError } from "@/lib/errors/app-error";

import { countActiveAdmins, getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { setMembershipActiveSchema } from "../schemas/user-schema";
import {
  assertCanManageMembership,
  assertCanManageUsers,
  assertNotLastActiveAdmin,
} from "../services/membership-rules";

/**
 * Memberships are deactivated, never deleted (prospects/activity reference them).
 * Deactivating revokes every session of the user; their prospects stay assigned and visible
 * to managers so they can be reassigned.
 */
export async function setMembershipActive(input: unknown) {
  return runAction(
    {
      schema: setMembershipActiveSchema,
      permission: "users:view",
      handler: async ({ input, ctx }) => {
        assertCanManageUsers(ctx);
        const before = await getMembershipOrThrow(ctx, input.id);
        if (before.userId === ctx.userId) {
          throw AppError.businessRule("No puedes desactivar tu propia membresía");
        }
        assertCanManageMembership(ctx, before);
        if (before.isActive === input.isActive) return { id: before.id };

        if (!input.isActive) {
          assertNotLastActiveAdmin({
            current: { role: before.role, isActive: before.isActive },
            next: { role: before.role, isActive: false },
            activeAdminCount: await countActiveAdmins(ctx),
          });
        }

        await db.transaction(async (tx) => {
          await tx
            .update(memberships)
            .set({ isActive: input.isActive })
            .where(and(eq(memberships.id, before.id), eq(memberships.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: input.isActive ? "user.activated" : "user.deactivated",
            entityType: "user",
            entityId: before.userId,
            entityLabel: before.name,
            branchId: before.branchId,
            metadata: { membershipId: before.id, role: before.role },
          });
        });

        if (!input.isActive) await revokeUserSessions(before.userId);

        revalidatePath("/users");
        revalidatePath("/branches");
        return { id: before.id };
      },
    },
    input,
  );
}
