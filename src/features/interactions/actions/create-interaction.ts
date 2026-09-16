"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db/client";
import { interactions } from "@/db/schema/interactions";
import { prospects } from "@/db/schema/prospects";
import { assertCatalogItem } from "@/features/catalogs/queries/get-catalog-options";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import { recordActivity } from "@/lib/audit";
import { runAction } from "@/lib/actions/run-action";
import { fullName } from "@/lib/utils/format";

import { getCatalogLabels } from "../queries/get-interaction-or-throw";
import { createInteractionSchema } from "../schemas/interaction-schema";

/** Logs an interaction with a prospect. The actor is always the author (`userId = ctx.userId`). */
export async function createInteraction(input: unknown) {
  return runAction(
    {
      schema: createInteractionSchema,
      permission: "interactions:create",
      handler: async ({ input, ctx }) => {
        const prospect = await getProspectOrThrow(ctx, input.prospectId);
        await assertCatalogItem(ctx, "interaction_type", input.typeId);
        if (input.outcomeId) await assertCatalogItem(ctx, "interaction_outcome", input.outcomeId);
        const labels = await getCatalogLabels(ctx, [input.typeId, input.outcomeId ?? ""]);
        const typeLabel = labels.get(input.typeId) ?? "Interacción";
        const outcomeLabel = input.outcomeId ? (labels.get(input.outcomeId) ?? null) : null;
        const occurredAtIso = input.occurredAt.toISOString();

        const id = await db.transaction(async (tx) => {
          const [row] = await tx
            .insert(interactions)
            .values({
              tenantId: ctx.tenantId,
              prospectId: prospect.id,
              userId: ctx.userId,
              typeId: input.typeId,
              outcomeId: input.outcomeId ?? null,
              occurredAt: input.occurredAt,
              notes: input.notes ?? null,
            })
            .returning({ id: interactions.id });
          if (!row) throw new Error("insert returned no row");

          // Last contact only moves forward (a backdated interaction never rewinds it).
          await tx
            .update(prospects)
            .set({
              lastContactAt: sql`greatest(coalesce(${prospects.lastContactAt}, ${occurredAtIso}::timestamptz), ${occurredAtIso}::timestamptz)`,
            })
            .where(and(eq(prospects.id, prospect.id), eq(prospects.tenantId, ctx.tenantId)));

          await recordActivity(tx, {
            tenantId: ctx.tenantId,
            actorUserId: ctx.userId,
            action: "interaction.created",
            entityType: "interaction",
            entityId: row.id,
            entityLabel: `${typeLabel} · ${fullName(prospect.firstName, prospect.lastName)}`,
            branchId: prospect.branchId,
            metadata: {
              prospectId: prospect.id,
              typeLabel,
              outcomeLabel,
              occurredAt: occurredAtIso,
            },
          });
          return row.id;
        });

        revalidatePath(`/prospects/${prospect.id}`);
        revalidatePath("/prospects");
        return { id };
      },
    },
    input,
  );
}
