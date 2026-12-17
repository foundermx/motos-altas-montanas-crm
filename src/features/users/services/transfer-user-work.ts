import "server-only";

import { and, count, eq, isNull, ne } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { prospects } from "@/db/schema/prospects";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import { isBranchScopedRole } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

/** Live prospects and pending follow-ups a member still owns (must be handed over before a baja). */
export async function countUserWork(
  executor: DbExecutor,
  ctx: TenantContext,
  userId: string,
): Promise<{ prospects: number; followUps: number }> {
  const [[p], [f]] = await Promise.all([
    executor
      .select({ total: count() })
      .from(prospects)
      .where(
        and(
          eq(prospects.tenantId, ctx.tenantId),
          eq(prospects.assignedUserId, userId),
          isNull(prospects.deletedAt),
        ),
      ),
    executor
      .select({ total: count() })
      .from(followUps)
      .where(
        and(
          eq(followUps.tenantId, ctx.tenantId),
          eq(followUps.assignedUserId, userId),
          eq(followUps.status, "pending"),
        ),
      ),
  ]);
  return { prospects: p?.total ?? 0, followUps: f?.total ?? 0 };
}

/**
 * Before removing a member, hands their live prospects and pending follow-ups to another ACTIVE
 * member of the tenant. A branch-scoped target (seller / branch manager) may only receive
 * prospects of their own branch. Each prospect gets its own `prospect.assigned` audit entry.
 */
export async function transferUserWork(
  tx: DbExecutor,
  ctx: TenantContext,
  fromUserId: string,
  toUserId: string,
): Promise<{ prospects: number; followUps: number; targetName: string }> {
  if (fromUserId === toUserId) {
    throw AppError.validation("Elige a otra persona", { transferToUserId: ["Elige otro usuario"] });
  }
  const target = await tx.query.memberships.findFirst({
    where: and(
      eq(memberships.tenantId, ctx.tenantId),
      eq(memberships.userId, toUserId),
      eq(memberships.isActive, true),
    ),
    columns: { userId: true, role: true, branchId: true },
    with: { user: { columns: { name: true } } },
  });
  if (!target) {
    throw AppError.validation("Usuario destino inválido", {
      transferToUserId: ["Debe ser un usuario activo de la organización"],
    });
  }
  // Prospects are only ever given to sellers.
  if (target.role !== "seller") {
    throw AppError.validation("Usuario destino inválido", {
      transferToUserId: ["Los prospectos solo se transfieren a un vendedor"],
    });
  }

  const owned = and(
    eq(prospects.tenantId, ctx.tenantId),
    eq(prospects.assignedUserId, fromUserId),
    isNull(prospects.deletedAt),
  );
  if (isBranchScopedRole(target.role)) {
    const [outside] = await tx
      .select({ total: count() })
      .from(prospects)
      .where(and(owned, target.branchId ? ne(prospects.branchId, target.branchId) : undefined));
    if ((outside?.total ?? 0) > 0) {
      throw AppError.businessRule(
        `${target.user.name} no puede recibir ${outside!.total} prospecto(s) de otra sucursal; elige a un vendedor de esa sucursal`,
      );
    }
  }

  const moved = await tx
    .update(prospects)
    .set({ assignedUserId: toUserId })
    .where(owned)
    .returning({
      id: prospects.id,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      branchId: prospects.branchId,
    });
  const movedFollowUps = await tx
    .update(followUps)
    .set({ assignedUserId: toUserId })
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assignedUserId, fromUserId),
        eq(followUps.status, "pending"),
      ),
    )
    .returning({ id: followUps.id });

  for (const p of moved) {
    await recordActivity(tx, {
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: "prospect.assigned",
      entityType: "prospect",
      entityId: p.id,
      entityLabel: fullName(p.firstName, p.lastName),
      branchId: p.branchId,
      changes: { assignedUserId: { from: fromUserId, to: toUserId } },
      metadata: { reason: "user_deactivated", assignedUserName: target.user.name },
    });
  }
  return {
    prospects: moved.length,
    followUps: movedFollowUps.length,
    targetName: target.user.name,
  };
}
