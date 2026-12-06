import "server-only";

import { and, asc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { catalogItems } from "@/db/schema/catalogs";
import { followUps, type FollowUpStatus } from "@/db/schema/follow-ups";
import { getProspectOrThrow } from "@/features/prospects/queries/get-prospect-or-throw";
import type { TenantContext } from "@/lib/tenant/types";

export type FollowUpListItem = {
  id: string;
  prospectId: string;
  title: string;
  status: FollowUpStatus;
  dueAt: Date;
  overdueRescheduleCount: number;
  completedAt: Date | null;
  notes: string | null;
  typeId: string | null;
  typeLabel: string | null;
  assignedUserId: string;
  assignedUserName: string;
  assignedUserImage: string | null;
  createdByUserId: string | null;
};

/**
 * Follow-ups of one prospect: pending first (soonest due first), then completed/cancelled
 * (most recent first). Scope is enforced by `getProspectOrThrow`.
 */
export async function listProspectFollowUps(
  ctx: TenantContext,
  prospectId: string,
): Promise<FollowUpListItem[]> {
  const prospect = await getProspectOrThrow(ctx, prospectId);
  const rows = await db
    .select({
      id: followUps.id,
      prospectId: followUps.prospectId,
      title: followUps.title,
      status: followUps.status,
      dueAt: followUps.dueAt,
      overdueRescheduleCount: followUps.overdueRescheduleCount,
      completedAt: followUps.completedAt,
      notes: followUps.notes,
      typeId: followUps.typeId,
      typeLabel: catalogItems.label,
      assignedUserId: followUps.assignedUserId,
      assignedUserName: users.name,
      assignedUserImage: users.image,
      createdByUserId: followUps.createdByUserId,
    })
    .from(followUps)
    .innerJoin(users, eq(users.id, followUps.assignedUserId))
    .leftJoin(catalogItems, eq(catalogItems.id, followUps.typeId))
    .where(and(eq(followUps.tenantId, ctx.tenantId), eq(followUps.prospectId, prospect.id)))
    .orderBy(asc(followUps.dueAt));

  const pending = rows.filter((r) => r.status === "pending");
  const closed = rows.filter((r) => r.status !== "pending").reverse();
  return [...pending, ...closed];
}
