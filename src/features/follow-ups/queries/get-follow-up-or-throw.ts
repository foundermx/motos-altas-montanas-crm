import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { followUps, type FollowUp } from "@/db/schema/follow-ups";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import { canAccessRecord } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Loads a follow-up of the current tenant together with its (non-deleted) prospect.
 * Visible when the prospect is in the actor's scope OR the actor is the assignee
 * (a seller keeps their agenda even if the prospect was reassigned). Otherwise NOT_FOUND.
 */
export async function getFollowUpOrThrow(
  ctx: TenantContext,
  id: string,
  executor: DbExecutor = db,
): Promise<{ followUp: FollowUp; prospect: Prospect }> {
  const [row] = await executor
    .select({ followUp: followUps, prospect: prospects })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .where(
      and(eq(followUps.id, id), eq(followUps.tenantId, ctx.tenantId), isNull(prospects.deletedAt)),
    )
    .limit(1);
  if (!row) throw AppError.notFound("Seguimiento");

  const isAssignee = row.followUp.assignedUserId === ctx.userId;
  if (!isAssignee && !canAccessRecord(ctx, row.prospect)) throw AppError.notFound("Seguimiento");
  return { followUp: row.followUp, prospect: row.prospect };
}
