import "server-only";

import type { DbExecutor } from "@/db/client";
import { membersWithPermission, notify } from "@/features/notifications/services/notify";
import { memberCoversBranch } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";

/** Tells everyone else who can hand out leads how many became free in the branches they cover. */
export async function notifyReleasedLeads(
  tx: DbExecutor,
  ctx: TenantContext,
  member: { userId: string; name: string },
  leads: readonly { branchId: string }[],
): Promise<void> {
  if (leads.length === 0) return;
  const managers = await membersWithPermission(ctx.tenantId, "prospects:assign", { executor: tx });
  await notify(
    tx,
    ctx.tenantId,
    managers
      .filter((m) => m.userId !== ctx.userId && m.userId !== member.userId)
      .map((m) => ({ m, n: leads.filter((l) => memberCoversBranch(m, l.branchId)).length }))
      .filter(({ n }) => n > 0)
      .map(({ m, n }) => ({
        userId: m.userId,
        kind: "leads_released" as const,
        title: n === 1 ? "1 prospecto libre" : `${n} prospectos libres`,
        body: `Eran de ${member.name}. Asígnalos a un vendedor.`,
        href: "/free-prospects",
      })),
  );
}
