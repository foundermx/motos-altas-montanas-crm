import "server-only";

import { and, desc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { catalogItems, pipelineStages } from "@/db/schema/catalogs";
import { interactions } from "@/db/schema/interactions";
import { stageColorSql } from "@/features/catalogs/stage-color";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import type { TenantContext } from "@/lib/tenant/types";

export type InteractionListItem = {
  id: string;
  typeId: string;
  typeLabel: string;
  outcomeId: string | null;
  outcomeLabel: string | null;
  outcomeColor: string | null;
  userId: string;
  userName: string;
  userImage: string | null;
  occurredAt: Date;
  notes: string | null;
};

/**
 * Interaction history of one prospect, newest first. The prospect is loaded through
 * `getProspectOrThrow` so tenant + scope are enforced before touching the history.
 */
/** Most recent interactions shown in the timeline (older history stays in the activity log). */
const INTERACTIONS_MAX_ITEMS = 100;

export async function listProspectInteractions(
  ctx: TenantContext,
  prospectId: string,
): Promise<InteractionListItem[]> {
  const prospect = await getProspectOrThrow(ctx, prospectId);
  const typeCatalog = alias(catalogItems, "type_catalog");
  const outcomeCatalog = alias(catalogItems, "outcome_catalog");

  return db
    .select({
      id: interactions.id,
      typeId: interactions.typeId,
      typeLabel: typeCatalog.label,
      outcomeId: interactions.outcomeId,
      outcomeLabel: outcomeCatalog.label,
      outcomeColor: stageColorSql(pipelineStages.category),
      userId: interactions.userId,
      userName: users.name,
      userImage: users.image,
      occurredAt: interactions.occurredAt,
      notes: interactions.notes,
    })
    .from(interactions)
    .innerJoin(typeCatalog, eq(typeCatalog.id, interactions.typeId))
    .leftJoin(outcomeCatalog, eq(outcomeCatalog.id, interactions.outcomeId))
    .leftJoin(pipelineStages, eq(pipelineStages.id, outcomeCatalog.stageId))
    .innerJoin(users, eq(users.id, interactions.userId))
    .where(
      and(
        eq(interactions.tenantId, ctx.tenantId),
        eq(interactions.prospectId, prospect.id),
        isNull(interactions.deletedAt),
      ),
    )
    .orderBy(desc(interactions.occurredAt), desc(interactions.createdAt))
    .limit(INTERACTIONS_MAX_ITEMS);
}
