import "server-only";

import { and, eq } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import type { TenantContext } from "@/lib/tenant/types";

/**
 * When a prospect changes hands (assignment or branch transfer), its PENDING follow-ups move
 * with it so the previous seller loses the task and the new responsible gains it. Without a
 * new assignee the tasks go to the actor performing the change (a manager in scope).
 * Returns the number of follow-ups moved.
 */
export async function reassignPendingFollowUps(
  tx: DbExecutor,
  ctx: TenantContext,
  args: { prospectId: string; fromUserId: string | null; toUserId: string | null },
): Promise<number> {
  const target = args.toUserId ?? ctx.userId;
  if (args.fromUserId === target) return 0;
  const conditions = [
    eq(followUps.tenantId, ctx.tenantId),
    eq(followUps.prospectId, args.prospectId),
    eq(followUps.status, "pending"),
  ];
  if (args.fromUserId) conditions.push(eq(followUps.assignedUserId, args.fromUserId));
  const moved = await tx
    .update(followUps)
    .set({ assignedUserId: target })
    .where(and(...conditions))
    .returning({ id: followUps.id });
  return moved.length;
}
