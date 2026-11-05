import "server-only";

import type { DbExecutor } from "@/db/client";
import { db } from "@/db/client";
import { countOverdueFollowUps } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { can } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * A manager may give a lead to a seller blocked by overdue follow-ups (that does not go through the
 * authorization flow), but it stays visible in the activity log. `null` when nothing is worth noting.
 */
export async function blockedAssigneeAudit(
  ctx: TenantContext,
  assignee: { id: string; name: string; role: Role } | null,
  executor: DbExecutor = db,
) {
  if (!assignee || assignee.id === ctx.userId) return null;
  if (can({ role: assignee.role }, "prospects:bypass_overdue_block")) return null;
  const overdue = await countOverdueFollowUps(ctx, assignee.id, executor);
  if (overdue === 0) return null;
  return {
    changes: {
      blockedAssignee: {
        from: null,
        to: `${assignee.name} (${overdue === 1 ? "1 vencido" : `${overdue} vencidos`})`,
      },
    },
    metadata: { assigneeBlocked: true, assigneeOverdueCount: overdue },
  };
}
