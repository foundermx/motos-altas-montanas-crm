"use server";

import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { branches } from "@/db/schema/branches";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";

import { createBranchSchema } from "../schemas/branch-schema";

export async function createBranch(input: unknown) {
  return runAction(
    {
      schema: createBranchSchema,
      permission: "branches:create",
      handler: async ({ input, ctx }) => {
        const branch = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(branches)
            .values({ tenantId: ctx.tenantId, ...input })
            .returning();
          if (!row) throw new Error("insert returned no row");
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "branch.created",
            entityType: "branch",
            entityId: row.id,
            entityLabel: row.name,
            branchId: row.id,
          });
          return row;
        });
        revalidatePath("/branches");
        return { id: branch.id };
      },
    },
    input,
  );
}
