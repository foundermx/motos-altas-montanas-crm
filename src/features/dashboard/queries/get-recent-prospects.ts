import "server-only";

import { and, desc, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { pipelineStages } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { prospectScopeWhere } from "./shared";

export type RecentProspect = {
  id: string;
  name: string;
  /** Tenant-editable stage label + color (never the semantic category). */
  stageName: string;
  stageColor: string;
  branchName: string;
  sellerName: string | null;
  phone: string | null;
  /** ISO string (serializable for client components); last interaction or creation. */
  lastContactAt: string | null;
};

/**
 * Newest prospects inside the actor's scope. Single query with joins (no N+1); the branch
 * column is dropped by the UI when the actor is already pinned to one branch.
 */
export async function getRecentProspects(
  ctx: TenantContext,
  filters: DashboardFilters,
  limit = 6,
): Promise<RecentProspect[]> {
  const rows = await db
    .select({
      id: prospects.id,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      phone: prospects.phone,
      lastContactAt: prospects.lastContactAt,
      stageName: pipelineStages.name,
      stageColor: pipelineStages.color,
      branchName: branches.name,
      sellerName: users.name,
    })
    .from(prospects)
    .innerJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, prospects.stageId),
        eq(pipelineStages.tenantId, prospects.tenantId),
      ),
    )
    .innerJoin(
      branches,
      and(eq(branches.id, prospects.branchId), eq(branches.tenantId, prospects.tenantId)),
    )
    .leftJoin(users, eq(users.id, prospects.assignedUserId))
    .where(prospectScopeWhere(ctx, filters))
    .orderBy(desc(prospects.createdAt))
    .limit(limit);

  return rows.map((r) => ({
    id: r.id,
    name: fullName(r.firstName, r.lastName),
    stageName: r.stageName,
    stageColor: r.stageColor,
    branchName: r.branchName,
    sellerName: r.sellerName,
    phone: r.phone,
    lastContactAt: r.lastContactAt?.toISOString() ?? null,
  }));
}
