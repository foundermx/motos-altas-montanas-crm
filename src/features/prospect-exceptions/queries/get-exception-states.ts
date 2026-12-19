import "server-only";

import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/db/client";
import { users } from "@/db/schema/auth";
import { branches } from "@/db/schema/branches";
import { prospectCreationExceptions } from "@/db/schema/prospect-creation-exceptions";
import { countOverdueByUser } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { memberCoversBranch } from "@/lib/permissions/scope";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { exceptionIdFromKey, exceptionRequestNotice } from "../services/exception-notices";

export type ExceptionState = {
  id: string;
  sellerName: string;
  label: string;
  color: string;
  /** Pending and the reader may answer it: the notice carries the buttons. */
  canDecide: boolean;
  /** Text of a request still waiting, with the figures of now and not those of when it was sent. */
  waitingBody: string | null;
};

/**
 * Where each authorization request stands now, for the notices that talk about one (by dedupe key).
 * Only requests the reader is part of: their own, or the ones they may authorize.
 */
export async function getExceptionStates(
  ctx: TenantContext,
  keys: (string | null)[],
  now: Date = new Date(),
): Promise<Map<string, ExceptionState>> {
  const ids = [...new Set(keys.flatMap((k) => exceptionIdFromKey(k) ?? []))];
  if (ids.length === 0) return new Map();
  const t = prospectCreationExceptions;
  const rows = await db
    .select({
      id: t.id,
      status: t.status,
      expiresAt: t.expiresAt,
      branchId: t.branchId,
      sellerUserId: t.sellerUserId,
      sellerName: users.name,
      branchName: branches.name,
      reason: t.reason,
    })
    .from(t)
    .innerJoin(users, eq(users.id, t.sellerUserId))
    .leftJoin(branches, and(eq(branches.id, t.branchId), eq(branches.tenantId, t.tenantId)))
    .where(and(eq(t.tenantId, ctx.tenantId), inArray(t.id, ids)));

  const overdue = rows.some((r) => r.status === "pending")
    ? await countOverdueByUser(ctx, now)
    : new Map<string, number>();

  const states = new Map<string, ExceptionState>();
  for (const r of rows) {
    const authorizes =
      can(ctx, "prospects:authorize_exception") && memberCoversBranch(ctx, r.branchId);
    if (!authorizes && r.sellerUserId !== ctx.userId) continue;
    const expired = r.status === "approved" && r.expiresAt !== null && r.expiresAt < now;
    const [label, color] = expired
      ? ["Venció sin usarse", "var(--stage-not_interested)"]
      : {
          pending: ["Pendiente", "var(--temp-warm)"] as const,
          approved: ["Aprobada", "var(--success)"] as const,
          used: ["Aprobada · ya usada", "var(--success)"] as const,
          rejected: ["Rechazada", "var(--destructive)"] as const,
        }[r.status];
    states.set(r.id, {
      id: r.id,
      sellerName: r.sellerName,
      label,
      color,
      canDecide: authorizes && r.status === "pending",
      waitingBody:
        authorizes && r.status === "pending"
          ? exceptionRequestNotice({ ...r, overdue: overdue.get(r.sellerUserId) ?? 0 }).body
          : null,
    });
  }
  return states;
}
