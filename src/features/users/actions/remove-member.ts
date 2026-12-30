"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { phoneChangeRequests } from "@/db/schema/phone-change-requests";
import { runAction } from "@/lib/actions/run-action";
import { recordActivity } from "@/lib/audit";
import { revokeUserSessions } from "@/lib/auth/revoke-user-sessions";
import { AppError } from "@/lib/errors/app-error";

import { countActiveAdmins, getMembershipOrThrow } from "../queries/get-membership-or-throw";
import { memberIdSchema } from "../schemas/user-schema";
import { assertCanRemoveMembership, assertNotLastActiveAdmin } from "../services/membership-rules";
import { notifyReleasedLeads } from "../services/released-leads-notice";
import { closePendingRequests, releaseUserWork } from "../services/transfer-user-work";

/**
 * "Despedir" (`users:remove`, admin): like a baja, but for good. The member leaves every list, can't
 * be reactivated and frees their WhatsApp number. The row is marked, not deleted: their sales,
 * interactions and activity log keep pointing to them. Their open leads go to "Prospectos libres"
 * for a manager to hand out. Works on active and inactive members.
 */
export async function removeMember(input: unknown) {
  return runAction(
    {
      schema: memberIdSchema,
      permission: "users:remove",
      handler: async ({ input, ctx }) => {
        const before = await getMembershipOrThrow(ctx, input.id);
        assertCanRemoveMembership(ctx, before);
        assertNotLastActiveAdmin({
          current: { role: before.role, isActive: before.isActive },
          next: { role: before.role, isActive: false },
          activeAdminCount: await countActiveAdmins(ctx),
        });
        const now = new Date();
        const releasedProspects = await db.transaction(async (tx) => {
          const released = await releaseUserWork(tx, ctx, before);
          await closePendingRequests(tx, ctx, before.userId);
          // Approving one later would write the number back on someone who is gone.
          const r = phoneChangeRequests;
          await tx
            .update(r)
            .set({ status: "rejected", decidedByUserId: ctx.userId, decidedAt: now })
            .where(
              and(
                eq(r.tenantId, ctx.tenantId),
                eq(r.userId, before.userId),
                eq(r.status, "pending"),
              ),
            );
          const removed = await tx
            .update(memberships)
            .set({ isActive: false, removedAt: now, whatsappPhone: null })
            .where(
              and(
                eq(memberships.id, before.id),
                eq(memberships.tenantId, ctx.tenantId),
                isNull(memberships.removedAt),
              ),
            )
            .returning({ id: memberships.id });
          if (removed.length === 0) throw AppError.notFound("Usuario");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.removed",
            entityType: "user",
            entityId: before.userId,
            entityLabel: before.name,
            branchId: before.branchId,
            metadata: {
              membershipId: before.id,
              role: before.role,
              ...(released.length > 0 ? { releasedProspects: released.length } : {}),
            },
          });
          await notifyReleasedLeads(tx, ctx, before, released);
          return released.length;
        });

        await revokeUserSessions(before.userId);

        revalidatePath("/users", "layout");
        revalidatePath("/branches", "layout");
        revalidatePath("/prospects");
        revalidatePath("/free-prospects");
        revalidatePath("/pipeline");
        revalidatePath("/follow-ups");
        return { id: before.id, releasedProspects };
      },
    },
    input,
  );
}
