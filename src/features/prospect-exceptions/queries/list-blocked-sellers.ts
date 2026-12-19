import "server-only";

import { and, asc, eq, gt, inArray, or } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { followUps } from "@/db/schema/follow-ups";
import { memberships } from "@/db/schema/memberships";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { prospects } from "@/db/schema/prospects";
import { blockingFollowUps } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { rolesWithPermission } from "@/features/notifications/services/notify";
import { assertCan, can } from "@/lib/permissions/can";
import { canAccessRecord, scopeCondition } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import { fullName } from "@/lib/utils/format";

export type BlockingFollowUp = {
  id: string;
  title: string;
  dueAt: Date;
  prospectId: string;
  prospectName: string;
  prospectPhone: string | null;
};

export type BlockedSeller = {
  userId: string;
  name: string;
  image: string | null;
  branchName: string | null;
  /** The seller's own WhatsApp; null until someone captures it. */
  whatsappPhone: string | null;
  /** Same number the block uses (`countOverdueFollowUps`), whoever is looking. */
  overdueCount: number;
  /** The ones the viewer may open, oldest first. */
  followUps: BlockingFollowUp[];
  /** Overdue on another branch's leads: they count for the block, but the viewer can't see them. */
  hiddenCount: number;
  /** `authorized`: may still register one prospect today. `requested`: waiting for an answer. */
  access: "blocked" | "requested" | "authorized";
};

/** Who the block applies to, derived from the matrix (same rule as `getCreationGate`). */
const BLOCKABLE_ROLES = rolesWithPermission("prospects:create").filter(
  (role) => !can({ role }, "prospects:bypass_overdue_block"),
);

/**
 * Sellers who can't register prospects right now and the overdue follow-ups that cause it, most
 * overdue first. Authorizers only: tenant-wide roles see everyone, a branch manager their branch.
 */
export async function listBlockedSellers(
  ctx: TenantContext,
  now: Date = new Date(),
): Promise<BlockedSeller[]> {
  assertCan(ctx, "prospects:authorize_exception");

  const rows = await db
    .select({
      id: followUps.id,
      title: followUps.title,
      dueAt: followUps.dueAt,
      userId: memberships.userId,
      name: users.name,
      image: users.image,
      branchName: branches.name,
      whatsappPhone: memberships.whatsappPhone,
      prospectId: prospects.id,
      prospectFirstName: prospects.firstName,
      prospectLastName: prospects.lastName,
      prospectPhone: prospects.phone,
      prospectBranchId: prospects.branchId,
      prospectAssignedUserId: prospects.assignedUserId,
    })
    .from(followUps)
    .innerJoin(
      prospects,
      and(eq(prospects.id, followUps.prospectId), eq(prospects.tenantId, followUps.tenantId)),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, followUps.tenantId),
        eq(memberships.userId, followUps.assignedUserId),
      ),
    )
    .innerJoin(users, eq(users.id, memberships.userId))
    .leftJoin(branches, eq(branches.id, memberships.branchId))
    .where(
      and(
        blockingFollowUps(ctx, now),
        scopeCondition(ctx, {
          tenantId: memberships.tenantId,
          branchId: memberships.branchId,
          assignedUserId: memberships.userId,
        }),
        eq(memberships.isActive, true),
        inArray(memberships.role, BLOCKABLE_ROLES),
      ),
    )
    .orderBy(asc(followUps.dueAt), asc(followUps.createdAt));
  if (rows.length === 0) return [];

  const sellers = new Map<string, BlockedSeller>();
  for (const r of rows) {
    const seller = sellers.get(r.userId) ?? {
      userId: r.userId,
      name: r.name,
      image: r.image,
      branchName: r.branchName,
      whatsappPhone: r.whatsappPhone,
      overdueCount: 0,
      followUps: [],
      hiddenCount: 0,
      access: "blocked" as const,
    };
    sellers.set(r.userId, seller);
    seller.overdueCount += 1;
    const visible = canAccessRecord(ctx, {
      tenantId: ctx.tenantId,
      branchId: r.prospectBranchId,
      assignedUserId: r.prospectAssignedUserId,
    });
    if (visible) {
      seller.followUps.push({
        id: r.id,
        title: r.title,
        dueAt: r.dueAt,
        prospectId: r.prospectId,
        prospectName: fullName(r.prospectFirstName, r.prospectLastName),
        prospectPhone: r.prospectPhone,
      });
    } else seller.hiddenCount += 1;
  }

  const t = prospectCreationExceptions;
  const open = await db
    .select({ sellerUserId: t.sellerUserId, status: t.status })
    .from(t)
    .where(
      and(
        eq(t.tenantId, ctx.tenantId),
        inArray(t.sellerUserId, [...sellers.keys()]),
        or(eq(t.status, "pending"), and(eq(t.status, "approved"), gt(t.expiresAt, now))),
      ),
    );
  for (const e of open) {
    const seller = sellers.get(e.sellerUserId);
    if (!seller) continue;
    if (e.status === "approved") seller.access = "authorized";
    else if (seller.access === "blocked") seller.access = "requested";
  }

  return [...sellers.values()].sort(
    (a, b) => b.overdueCount - a.overdueCount || a.name.localeCompare(b.name, "es"),
  );
}
