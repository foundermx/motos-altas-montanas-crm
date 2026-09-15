"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { branches } from "@/db/schema/branches";
import { diffChanges, recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";
import { canAccessBranch } from "@/lib/permissions/scope";

import { getBranchOrThrow } from "../queries/get-branches";
import { updateBranchSchema } from "../schemas/branch-schema";

const AUDITED_FIELDS = ["name", "code", "address", "city", "phone"] as const;

export async function updateBranch(input: unknown) {
  return runAction(
    {
      schema: updateBranchSchema,
      permission: "branches:update",
      handler: async ({ input, ctx }) => {
        const { id, ...fields } = input;
        const before = await getBranchOrThrow(ctx, id);
        if (!canAccessBranch(ctx, before.id)) throw AppError.notFound("Sucursal");

        await db.transaction(async (tx) => {
          await tx
            .update(branches)
            .set(fields)
            .where(and(eq(branches.id, id), eq(branches.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "branch.updated",
            entityType: "branch",
            entityId: id,
            entityLabel: fields.name,
            branchId: id,
            changes: diffChanges(before, fields, AUDITED_FIELDS),
          });
        });
        revalidatePath("/branches");
        return { id };
      },
    },
    input,
  );
}
