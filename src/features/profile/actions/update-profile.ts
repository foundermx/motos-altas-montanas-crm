"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { memberships } from "@/db/schema/memberships";
import { runAction } from "@/lib/actions/run-action";
import { diffChanges, recordActivity } from "@/lib/audit";

import { getOwnWhatsappPhone } from "../queries/get-own-whatsapp-phone";
import { updateProfileSchema } from "../schemas/profile-schema";

/**
 * Edits the actor's own name and their WhatsApp number for the daily digest. No permission
 * gate: every active member owns their profile. Role, branch and status are membership data
 * and stay off limits here (see `features/users`). The name is global (visible in every
 * tenant); the WhatsApp number belongs to the active membership only. The audit entry lands
 * in the active tenant.
 */
export async function updateProfile(input: unknown) {
  return runAction(
    {
      schema: updateProfileSchema,
      handler: async ({ input, ctx }) => {
        const before = { name: ctx.user.name, whatsappPhone: await getOwnWhatsappPhone(ctx) };
        // Omitted (older client) keeps the current number; "" arrives as null and clears it.
        const whatsappPhone =
          input.whatsappPhone === undefined ? before.whatsappPhone : input.whatsappPhone;
        const nameChanged = before.name !== input.name;
        const phoneChanged = before.whatsappPhone !== whatsappPhone;
        if (!nameChanged && !phoneChanged) return { id: ctx.userId };

        await db.transaction(async (tx) => {
          if (nameChanged) {
            await tx.update(users).set({ name: input.name }).where(eq(users.id, ctx.userId));
          }
          if (phoneChanged) {
            await tx
              .update(memberships)
              .set({ whatsappPhone })
              .where(
                and(eq(memberships.id, ctx.membershipId), eq(memberships.tenantId, ctx.tenantId)),
              );
          }
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.updated",
            entityType: "user",
            entityId: ctx.userId,
            entityLabel: input.name,
            branchId: ctx.branchId,
            metadata: { membershipId: ctx.membershipId, self: true },
            changes: diffChanges(before, { name: input.name, whatsappPhone }, [
              "name",
              "whatsappPhone",
            ]),
          });
        });

        revalidatePath("/", "layout");
        return { id: ctx.userId };
      },
    },
    input,
  );
}
