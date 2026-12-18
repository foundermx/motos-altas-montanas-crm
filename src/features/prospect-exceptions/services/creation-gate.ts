import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { countOverdueFollowUps } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

export type CreationGate =
  | { kind: "open" }
  /** Overdue follow-ups, but an approved exception is waiting to be used. */
  | { kind: "exception"; overdue: number; exceptionId: string; expiresAt: Date }
  | { kind: "blocked"; overdue: number; pendingRequest: { id: string; createdAt: Date } | null };

/**
 * Whether the actor may register a prospect right now. Members with
 * `prospects:bypass_overdue_block` are never blocked; sellers are blocked while they have
 * overdue follow-ups unless an authorizer approved an exception (single use, same day).
 */
export async function getCreationGate(
  ctx: TenantContext,
  executor: DbExecutor = db,
): Promise<CreationGate> {
  if (can(ctx, "prospects:bypass_overdue_block")) return { kind: "open" };
  const overdue = await countOverdueFollowUps(ctx, ctx.userId, executor);
  if (overdue === 0) return { kind: "open" };

  const mine = and(
    eq(prospectCreationExceptions.tenantId, ctx.tenantId),
    eq(prospectCreationExceptions.sellerUserId, ctx.userId),
  );
  const [approved] = await executor
    .select({ id: prospectCreationExceptions.id, expiresAt: prospectCreationExceptions.expiresAt })
    .from(prospectCreationExceptions)
    .where(
      and(
        mine,
        eq(prospectCreationExceptions.status, "approved"),
        gt(prospectCreationExceptions.expiresAt, new Date()),
      ),
    )
    .orderBy(desc(prospectCreationExceptions.decidedAt))
    .limit(1);
  if (approved?.expiresAt) {
    return { kind: "exception", overdue, exceptionId: approved.id, expiresAt: approved.expiresAt };
  }

  const [pending] = await executor
    .select({ id: prospectCreationExceptions.id, createdAt: prospectCreationExceptions.createdAt })
    .from(prospectCreationExceptions)
    .where(and(mine, eq(prospectCreationExceptions.status, "pending")))
    .orderBy(desc(prospectCreationExceptions.createdAt))
    .limit(1);
  return { kind: "blocked", overdue, pendingRequest: pending ?? null };
}

/** Marks an approved exception as consumed by `prospectId` (inside the creation transaction). */
export async function consumeException(
  tx: DbExecutor,
  ctx: TenantContext,
  exceptionId: string,
  prospectId: string,
): Promise<boolean> {
  const rows = await tx
    .update(prospectCreationExceptions)
    .set({ status: "used", usedAt: new Date(), usedProspectId: prospectId })
    .where(
      and(
        eq(prospectCreationExceptions.id, exceptionId),
        eq(prospectCreationExceptions.tenantId, ctx.tenantId),
        eq(prospectCreationExceptions.sellerUserId, ctx.userId),
        eq(prospectCreationExceptions.status, "approved"),
        gt(prospectCreationExceptions.expiresAt, new Date()),
      ),
    )
    .returning({ id: prospectCreationExceptions.id });
  return rows.length === 1;
}

/**
 * One "X solicita registrar un prospecto" notice per authorizer and request, under this key, so
 * deciding the request (by anyone) rewrites every copy with the outcome and marks it read (49).
 */
export function exceptionNoticeKey(exceptionId: string): string {
  return `exception:${exceptionId}`;
}

export function overdueMessage(overdue: number): string {
  return overdue === 1
    ? "Tienes 1 seguimiento vencido. Complétalo o solicita autorización para registrar un prospecto."
    : `Tienes ${overdue} seguimientos vencidos. Complétalos o solicita autorización para registrar un prospecto.`;
}
