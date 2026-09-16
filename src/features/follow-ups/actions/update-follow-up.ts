"use server";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { assertAssignable } from "@/features/users/queries/get-assignable-users";
import { diffChanges, recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { runAction } from "@/lib/actions/run-action";

import { getFollowUpOrThrow } from "../queries/get-follow-up-or-throw";
import { updateFollowUpSchema } from "../schemas/follow-up-schema";
import { revalidateFollowUpPaths } from "../services/revalidate";

const AUDITED_FIELDS = ["title", "typeId", "dueAt", "assignedUserId", "notes"] as const;

/** Edits or reschedules a pending follow-up. Only provided fields change. */
export async function updateFollowUp(input: unknown) {
  return runAction(
    {
      schema: updateFollowUpSchema,
      permission: "follow_ups:manage",
      handler: async ({ input, ctx }) => {
        const { id, ...patch } = input;
        const { followUp: before, prospect } = await getFollowUpOrThrow(ctx, id);
        if (before.status !== "pending") {
          throw AppError.businessRule("Solo se pueden editar seguimientos pendientes");
        }

        const fields: Partial<typeof before> = {};
        if (patch.title !== undefined) fields.title = patch.title;
        if (patch.dueAt !== undefined) fields.dueAt = patch.dueAt;
        if (patch.notes !== undefined) fields.notes = patch.notes;
        if (patch.typeId !== undefined) {
          if (patch.typeId) await assertCatalogItem(ctx, "interaction_type", patch.typeId);
          fields.typeId = patch.typeId;
        }
        if (patch.assignedUserId !== undefined && patch.assignedUserId !== null) {
          if (patch.assignedUserId !== before.assignedUserId) {
            await assertAssignable(ctx, patch.assignedUserId, prospect.branchId);
          }
          fields.assignedUserId = patch.assignedUserId;
        }

        const changes = diffChanges(before, fields, AUDITED_FIELDS);
        if (Object.keys(changes).length === 0) return { id };

        await db.transaction(async (tx) => {
          await tx
            .update(followUps)
            .set(fields)
            .where(and(eq(followUps.id, id), eq(followUps.tenantId, ctx.tenantId)));
          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "follow_up.updated",
            entityType: "follow_up",
            entityId: id,
            entityLabel: fields.title ?? before.title,
            branchId: prospect.branchId,
            changes,
            metadata: { prospectId: prospect.id },
          });
        });

        revalidateFollowUpPaths(prospect.id);
        return { id };
      },
    },
    input,
  );
}
