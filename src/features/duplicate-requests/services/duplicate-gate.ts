import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { db, type DbExecutor } from "@/db/client";
import { prospectDuplicateRequests } from "@/db/schema/prospect-duplicate-requests";
import type { DuplicateMatch } from "@/features/prospects/queries/find-prospect-duplicates";
import type { TenantContext } from "@/lib/tenant/types";

import { canAgreeOnDuplicate, phoneDuplicateOwner } from "./duplicate-rules";

export type PhoneDuplicateGate =
  | { kind: "none" }
  /** The new lead's assignee already has this client: plain block, nothing to agree on. */
  | { kind: "own"; match: DuplicateMatch }
  /** The managers agreed: the actor may register it once. */
  | { kind: "approved"; match: DuplicateMatch; requestId: string }
  /** The actor may agree themselves («Llegamos a un acuerdo» in the form). */
  | { kind: "can_agree"; match: DuplicateMatch }
  /** Needs the managers' agreement; `pending` = they were already told. */
  | { kind: "blocked"; match: DuplicateMatch; pending: boolean };

const t = prospectDuplicateRequests;

/**
 * What a repeated phone means for the actor registering a new lead for `assigneeUserId`.
 * `phones` = every live lead with that phone, oldest first (the original decides who authorizes).
 */
export async function getPhoneDuplicateGate(
  ctx: TenantContext,
  phones: DuplicateMatch[],
  phoneNormalized: string | null,
  assigneeUserId: string | null,
  executor: DbExecutor = db,
): Promise<PhoneDuplicateGate> {
  const match = phones[0];
  if (!match || !phoneNormalized) return { kind: "none" };
  if (phoneDuplicateOwner(assigneeUserId, phones) === "own") return { kind: "own", match };

  const [open] = await executor
    .select({ id: t.id, status: t.status })
    .from(t)
    .where(
      and(
        eq(t.tenantId, ctx.tenantId),
        eq(t.sellerUserId, ctx.userId),
        eq(t.phoneNormalized, phoneNormalized),
        inArray(t.status, ["pending", "approved"]),
      ),
    )
    .orderBy(sql`(${t.status} = 'approved') desc`)
    .limit(1);
  if (open?.status === "approved") return { kind: "approved", match, requestId: open.id };
  if (canAgreeOnDuplicate(ctx, match.branchId)) return { kind: "can_agree", match };
  return { kind: "blocked", match, pending: Boolean(open) };
}

/** Marks the approval as used by `prospectId` (inside the creation transaction). */
export async function consumeDuplicateApproval(
  tx: DbExecutor,
  ctx: TenantContext,
  requestId: string,
  prospectId: string,
): Promise<boolean> {
  const rows = await tx
    .update(t)
    .set({ status: "used", usedAt: new Date(), usedProspectId: prospectId })
    .where(
      and(
        eq(t.id, requestId),
        eq(t.tenantId, ctx.tenantId),
        eq(t.sellerUserId, ctx.userId),
        eq(t.status, "approved"),
      ),
    )
    .returning({ id: t.id });
  return rows.length === 1;
}
