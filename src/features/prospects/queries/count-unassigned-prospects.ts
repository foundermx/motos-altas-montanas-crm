import "server-only";

import { and, count, isNull } from "drizzle-orm";

import { db } from "@/db/client";
import { prospects } from "@/db/schema/prospects";
import { scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

/** Live leads in the actor's scope without a seller (from before it became mandatory). */
export async function countUnassignedProspects(ctx: TenantContext): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(prospects)
    .where(
      and(
        scopeCondition(ctx, {
          tenantId: prospects.tenantId,
          branchId: prospects.branchId,
          assignedUserId: prospects.assignedUserId,
          deletedAt: prospects.deletedAt,
        }),
        isNull(prospects.assignedUserId),
      ),
    );
  return row?.total ?? 0;
}
