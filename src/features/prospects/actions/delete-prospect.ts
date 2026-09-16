"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getProspectOrThrow } from "../queries/get-prospect-or-throw";
import { deleteProspectSchema } from "../schemas/prospect-schema";

/** Soft delete: sets `deletedAt`; the row stays for audit/metrics history. */
export async function deleteProspect(input: unknown) {
  return runAction(
    {
      schema: deleteProspectSchema,
      permission: "prospects:delete",
      handler: async ({ input, ctx }) => {
        const before = await getProspectOrThrow(ctx, input.id);
        await db.transaction(async (tx) => {
          await tx
            .update(prospects)
            .set({ deletedAt: new Date() })
            .where(and(eq(prospects.id, input.id), eq(prospects.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "prospect.deleted",
            entityType: "prospect",
            entityId: input.id,
            entityLabel: fullName(before.firstName, before.lastName),
            branchId: before.branchId,
          });
        });
        revalidatePath("/prospects");
        revalidatePath("/pipeline");
        revalidatePath("/follow-ups");
        return { id: input.id };
      },
    },
    input,
  );
}
