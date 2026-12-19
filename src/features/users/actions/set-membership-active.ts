"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { AppError } from "@/lib/errors/app-error";
import { memberships } from "@/db/schema/memberships";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { revokeUserSessions } from "@/lib/auth/revoke-user-sessions";

import { countActiveAdmins, getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { setMembershipActiveSchema } from "../schemas/user-schema";
import {
  closePendingRequests,
  getUserWork,
  transferUserWork,
} from "../services/transfer-user-work";
import {
  assertCanSetMembershipActive,
  assertNotLastActiveAdmin,
} from "../services/membership-rules";

/**
 * Only `users:set_active` (admin, supervisor) may do this — never branch managers.
 * Memberships are deactivated, never deleted (prospects/activity reference them).
 * Deactivating revokes every session of the user. Whoever still owns open leads or pending
 * follow-ups must hand them to someone (`transferTo`): nothing is left without a responsible.
 */
export async function setMembershipActive(input: unknown) {
  return runAction(
    {
      schema: setMembershipActiveSchema,
      permission: "users:set_active",
      handler: async ({ input, ctx }) => {
        const transferTo = input.transferTo ?? [];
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
          if (transferTo.length === 0) {
            const work = await getUserWork(db, ctx, before.userId);
            if (work.leads.length > 0 || work.followUps > 0) {
              const message = `Tiene ${work.leads.length} prospecto(s) activo(s) y ${work.followUps} seguimiento(s) pendiente(s): elige a quién pasárselos`;
              throw AppError.validation(message, { transferTo: [message] });
            }
          }
        }

        const transferred = await db.transaction(async (tx) => {
          const transfer =
            !input.isActive && transferTo.length > 0
              ? await transferUserWork(tx, ctx, before.userId, transferTo, "user_deactivated")
              : null;
          if (!input.isActive) await closePendingRequests(tx, ctx, before.userId);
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
                    transferredTo: transferTo,
                    transferredToName: transfer.targetNames.join(", "),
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
