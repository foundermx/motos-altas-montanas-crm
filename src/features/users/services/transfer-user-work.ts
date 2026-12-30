import "server-only";

import { and, asc, count, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";

import type { DbExecutor } from "@/db/client";
import { users } from "@/db/schema/auth";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { prospects } from "@/db/schema/prospects";
import { isOpenLead } from "@/features/dashboard/queries/shared";
import { recordActivity } from "@/lib/audit";
import { AppError } from "@/lib/errors/app-error";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

import { splitPortfolio, type PortfolioLead } from "./split-portfolio";

export type UserWork = {
  /** Open leads, in the order they are shared. Sold and lost ones stay as their history. */
  leads: PortfolioLead[];
  followUps: number;
  pendingRequests: number;
};

/** What a member has in their name: what has to be handed over before a baja. */
export async function getUserWork(
  executor: DbExecutor,
  ctx: TenantContext,
  userId: string,
): Promise<UserWork> {
  const t = prospectCreationExceptions;
  const [leads, [f], [r]] = await Promise.all([
    executor
      .select({
        id: prospects.id,
        firstName: prospects.firstName,
        lastName: prospects.lastName,
        branchId: prospects.branchId,
      })
      .from(prospects)
      .where(
        and(eq(prospects.tenantId, ctx.tenantId), eq(prospects.assignedUserId, userId), isOpenLead),
      )
      .orderBy(asc(prospects.folio)),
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
    executor
      .select({ total: count() })
      .from(t)
      .where(
        and(eq(t.tenantId, ctx.tenantId), eq(t.sellerUserId, userId), eq(t.status, "pending")),
      ),
  ]);
  return {
    leads: leads.map((p) => ({
      id: p.id,
      name: fullName(p.firstName, p.lastName),
      branchId: p.branchId,
    })),
    followUps: f?.total ?? 0,
    pendingRequests: r?.total ?? 0,
  };
}

export type TransferResult = { prospects: number; followUps: number; targetNames: string[] };

const invalid = (message: string) => AppError.validation(message, { transferTo: [message] });

/**
 * Hands every open lead of `fromUserId` (with its pending follow-ups) to one or several ACTIVE
 * sellers, evenly and within each lead's branch (`splitPortfolio`). All or nothing. Each lead gets
 * its own `prospect.assigned` entry, so the log says who gave what to whom.
 */
export async function transferUserWork(
  tx: DbExecutor,
  ctx: TenantContext,
  fromUserId: string,
  toUserIds: readonly string[],
  reason: "user_deactivated" | "portfolio_transferred",
): Promise<TransferResult> {
  const ids = [...new Set(toUserIds)];
  if (ids.length === 0) throw invalid("Elige a quién pasarle la cartera");
  if (ids.includes(fromUserId)) throw invalid("Elige a otra persona");

  const rows = await tx
    .select({
      userId: memberships.userId,
      name: users.name,
      role: memberships.role,
      branchId: memberships.branchId,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        inArray(memberships.userId, ids),
        eq(memberships.isActive, true),
      ),
    );
  // Leads are only ever given to sellers.
  if (rows.length !== ids.length || rows.some((r) => r.role !== "seller")) {
    throw invalid("La cartera solo se pasa a vendedores activos de la organización");
  }
  // Same order as the request: the preview and this split must match.
  const targets = ids.map((id) => rows.find((r) => r.userId === id)!);

  const { leads } = await getUserWork(tx, ctx, fromUserId);
  const { owners, orphans } = splitPortfolio(leads, targets);
  if (orphans.length > 0) {
    throw AppError.businessRule(
      `${orphans.length === 1 ? "1 prospecto es" : `${orphans.length} prospectos son`} de otra sucursal: elige también a un vendedor de esa sucursal`,
    );
  }

  const nameOf = new Map(targets.map((t) => [t.userId, t.name]));
  const mine = and(
    eq(followUps.tenantId, ctx.tenantId),
    eq(followUps.assignedUserId, fromUserId),
    eq(followUps.status, "pending"),
  );
  let movedFollowUps = 0;
  for (const target of targets) {
    const received = leads.filter((l) => owners.get(l.id) === target.userId);
    if (received.length === 0) continue;
    const leadIds = received.map((l) => l.id);
    await tx
      .update(prospects)
      .set({ assignedUserId: target.userId })
      .where(and(eq(prospects.tenantId, ctx.tenantId), inArray(prospects.id, leadIds)));
    const tasks = await tx
      .update(followUps)
      .set({ assignedUserId: target.userId })
      .where(and(mine, inArray(followUps.prospectId, leadIds)))
      .returning({ id: followUps.id });
    movedFollowUps += tasks.length;
    for (const lead of received) {
      await recordActivity(tx, {
        tenantId: ctx.tenantId,
        actorUserId: ctx.userId,
        action: "prospect.assigned",
        entityType: "prospect",
        entityId: lead.id,
        entityLabel: lead.name,
        branchId: lead.branchId,
        changes: { assignedUserId: { from: fromUserId, to: target.userId } },
        metadata: { reason, assignedUserName: nameOf.get(target.userId) },
      });
    }
  }
  // Tasks on leads of someone else: nobody else would do them, the first one chosen takes them.
  const rest = await tx
    .update(followUps)
    .set({ assignedUserId: targets[0]!.userId })
    .where(mine)
    .returning({ id: followUps.id });

  return {
    prospects: leads.length,
    followUps: movedFollowUps + rest.length,
    targetNames: targets.map((t) => t.name),
  };
}

/**
 * Dismissal: every open lead of `member` is left without a seller ("Prospectos libres") for a
 * manager to hand out. Its pending follow-ups wait with it, still in the name of who left: assigning
 * a lead without a seller moves all its pending ones (`reassignPendingFollowUps`). Tasks on someone
 * else's lead go to that lead's seller. Sold and lost leads stay as their history. Returns the leads.
 */
export async function releaseUserWork(
  tx: DbExecutor,
  ctx: TenantContext,
  member: { userId: string; name: string },
): Promise<PortfolioLead[]> {
  const { leads } = await getUserWork(tx, ctx, member.userId);
  if (leads.length > 0) {
    await tx
      .update(prospects)
      .set({ assignedUserId: null })
      .where(
        and(
          eq(prospects.tenantId, ctx.tenantId),
          eq(prospects.assignedUserId, member.userId),
          inArray(
            prospects.id,
            leads.map((l) => l.id),
          ),
        ),
      );
  }
  for (const lead of leads) {
    await recordActivity(tx, {
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: "prospect.released",
      entityType: "prospect",
      entityId: lead.id,
      entityLabel: lead.name,
      branchId: lead.branchId,
      changes: { assignedUser: { from: member.name, to: null } },
      metadata: { fromUserId: member.userId },
    });
  }
  await tx
    .update(followUps)
    .set({ assignedUserId: sql`${prospects.assignedUserId}` })
    .from(prospects)
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assignedUserId, member.userId),
        eq(followUps.status, "pending"),
        eq(prospects.id, followUps.prospectId),
        eq(prospects.tenantId, followUps.tenantId),
        isNotNull(prospects.assignedUserId),
        ne(prospects.assignedUserId, member.userId),
      ),
    );
  return leads;
}

/**
 * Someone dismissed comes back while their old leads are still free: those pending follow-ups go to
 * whoever re-adds them (the rule for a lead without a seller), or they would block the returning
 * seller over leads that are no longer theirs.
 */
export async function detachFreeLeadFollowUps(
  tx: DbExecutor,
  ctx: TenantContext,
  userId: string,
): Promise<void> {
  await tx
    .update(followUps)
    .set({ assignedUserId: ctx.userId })
    .from(prospects)
    .where(
      and(
        eq(followUps.tenantId, ctx.tenantId),
        eq(followUps.assignedUserId, userId),
        eq(followUps.status, "pending"),
        eq(prospects.id, followUps.prospectId),
        eq(prospects.tenantId, followUps.tenantId),
        isNull(prospects.assignedUserId),
      ),
    );
}

/** Requests nobody can use any more: closed when their seller leaves. */
export async function closePendingRequests(
  tx: DbExecutor,
  ctx: TenantContext,
  userId: string,
): Promise<void> {
  const t = prospectCreationExceptions;
  await tx
    .update(t)
    .set({ status: "rejected", decidedByUserId: ctx.userId, decidedAt: new Date() })
    .where(and(eq(t.tenantId, ctx.tenantId), eq(t.sellerUserId, userId), eq(t.status, "pending")));
}
