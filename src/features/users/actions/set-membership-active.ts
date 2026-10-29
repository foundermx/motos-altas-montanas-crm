"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { revokeUserSessions } from "@/lib/auth/revoke-user-sessions";

import { countActiveAdmins, getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { setMembershipActiveSchema } from "../schemas/user-schema";
import { transferUserWork } from "../services/transfer-user-work";
import {
  assertCanSetMembershipActive,
  assertNotLastActiveAdmin,
} from "../services/membership-rules";

/**
 * Only `users:set_active` (admin, supervisor) may do this — never branch managers.
 * Memberships are deactivated, never deleted (prospects/activity reference them).
 * Deactivating revokes every session of the user; their prospects stay assigned and visible
 * to managers so they can be reassigned.
 */
export async function setMembershipActive(input: unknown) {
  return runAction(
    {
      schema: setMembershipActiveSchema,
      permission: "users:set_active",
      handler: async ({ input, ctx }) => {
        const before = await getMembershipOrThrow(ctx, input.id);
        assertCanSetMembershipActive(ctx, before);
        if (before.isActive === input.isActive) {
          return { id: before.id, transferredProspects: 0, transferredFollowUps: 0 };
        }

        if (!input.isActive) {
          assertNotLastActiveAdmin({
            current: { role: before.role, isActive: before.isActive },
            next: { role: before.role, isActive: false },
            activeAdminCount: await countActiveAdmins(ctx),
          });
        }

        const transferred = await db.transaction(async (tx) => {
          const transfer =
            !input.isActive && input.transferToUserId
              ? await transferUserWork(tx, ctx, before.userId, input.transferToUserId)
              : null;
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
            metadata: {
              membershipId: before.id,
              role: before.role,
              ...(transfer
                ? {
                    transferredTo: input.transferToUserId,
                    transferredToName: transfer.targetName,
                    transferredProspects: transfer.prospects,
                    transferredFollowUps: transfer.followUps,
                  }
                : {}),
            },
          });
          return transfer;
        });

        if (!input.isActive) await revokeUserSessions(before.userId);

        revalidatePath("/users");
        revalidatePath("/branches");
        revalidatePath("/prospects");
        return {
          id: before.id,
          transferredProspects: transferred?.prospects ?? 0,
          transferredFollowUps: transferred?.followUps ?? 0,
        };
      },
    },
    input,
  );
}
