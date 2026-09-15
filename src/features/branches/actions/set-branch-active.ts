"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { branches } from "@/db/schema/branches";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { getBranchOrThrow } from "../queries/get-branches";
import { setBranchActiveSchema } from "../schemas/branch-schema";

/** Branches are deactivated, never deleted (referenced by memberships/prospects). */
export async function setBranchActive(input: unknown) {
  return runAction(
    {
      schema: setBranchActiveSchema,
      permission: "branches:create",
      handler: async ({ input, ctx }) => {
        const before = await getBranchOrThrow(ctx, input.id);
        if (before.isActive === input.isActive) return { id: input.id };

        await db.transaction(async (tx) => {
          await tx
            .update(branches)
            .set({ isActive: input.isActive })
            .where(and(eq(branches.id, input.id), eq(branches.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: input.isActive ? "branch.activated" : "branch.deactivated",
            entityType: "branch",
            entityId: input.id,
            entityLabel: before.name,
            branchId: input.id,
          });
        });
        revalidatePath("/branches");
        return { id: input.id };
      },
    },
    input,
  );
}
