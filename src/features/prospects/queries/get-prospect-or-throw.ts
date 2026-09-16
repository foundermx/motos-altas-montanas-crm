import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { prospects, type Prospect } from "@/db/schema/prospects";
import { AppError } from "@/lib/errors/app-error";
import { assertCanAccessRecord } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * Loads a non-deleted prospect of the current tenant and enforces the actor's scope.
 * Out-of-scope or other-tenant ids are reported as NOT_FOUND (no existence leak).
 */
export async function getProspectOrThrow(
  ctx: TenantContext,
  prospectId: string,
  executor: DbExecutor = db,
): Promise<Prospect> {
  const [row] = await executor
    .select()
    .from(prospects)
    .where(
      and(
        eq(prospects.id, prospectId),
        eq(prospects.tenantId, ctx.tenantId),
        isNull(prospects.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw AppError.notFound("Prospecto");
  assertCanAccessRecord(ctx, row, "Prospecto");
  return row;
}
