"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { runAction } from "@/lib/actions/run-action";
import { diffChanges, recordActivity } from "@/lib/audit";

import { updateProfileSchema } from "../schemas/profile-schema";

/**
 * Edits the actor's own identity data (name). No permission gate: every active member owns
 * their profile. Role, branch and status are membership data and stay off limits here
 * (see `features/users`). The identity is global, so the change is visible in every tenant
 * the user belongs to; the audit entry lands in the active tenant.
 */
export async function updateProfile(input: unknown) {
  return runAction(
    {
      schema: updateProfileSchema,
      handler: async ({ input, ctx }) => {
        const before = { name: ctx.user.name };
        if (before.name === input.name) return { id: ctx.userId };

        await db.transaction(async (tx) => {
          await tx.update(users).set({ name: input.name }).where(eq(users.id, ctx.userId));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "user.updated",
            entityType: "user",
            entityId: ctx.userId,
            entityLabel: input.name,
            branchId: ctx.branchId,
            metadata: { membershipId: ctx.membershipId, self: true },
            changes: diffChanges(before, { name: input.name }, ["name"]),
          });
        });

        revalidatePath("/", "layout");
        return { id: ctx.userId };
      },
    },
    input,
  );
}
