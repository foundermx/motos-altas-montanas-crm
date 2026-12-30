import "server-only";

import { db } from "@/db/client";
import { prospectDuplicateRequests } from "@/db/schema/prospect-duplicate-requests";
import { membersWithPermission, notify } from "@/features/notifications/services/notify";
import { formatFolio } from "@/features/prospects/prospect-labels";
import type { DuplicateMatch } from "@/features/prospects/queries/find-prospect-duplicates";
import { recordActivity } from "@/lib/audit";
import type { TenantContext } from "@/lib/tenant/types";

import {
  DUPLICATE_REQUESTED_KIND,
  duplicateNoticeKey,
  duplicateNoticeRecipients,
} from "./duplicate-rules";

/**
 * A registration was stopped because the phone is another seller's lead: opens the request (once
 * per seller and phone; a second save changes nothing) and tells the managers of both branches,
 * the Director and the Supervisor. Runs in its own transaction: the create itself failed.
 */
export async function openDuplicateRequest(
  ctx: TenantContext,
  input: {
    match: DuplicateMatch;
    phone: string;
    phoneNormalized: string;
    /** Branch of the lead that was being created. */
    branchId: string;
    branchName: string;
  },
): Promise<void> {
  const { match } = input;
  const members = await membersWithPermission(ctx.tenantId, "prospects:authorize_exception");
  const recipients = duplicateNoticeRecipients(members, ctx.userId, [
    match.branchId,
    input.branchId,
  ]);

  await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(prospectDuplicateRequests)
      .values({
        tenantId: ctx.tenantId,
        sellerUserId: ctx.userId,
        branchId: input.branchId,
        existingProspectId: match.id,
        phone: input.phone,
        phoneNormalized: input.phoneNormalized,
      })
      .onConflictDoNothing()
      .returning({ id: prospectDuplicateRequests.id });
    if (!created) return; // already open: they were told the first time

    await recordActivity(tx, {
      tenantId: ctx.tenantId,
      actorUserId: ctx.userId,
      action: "prospect.duplicate_requested",
      entityType: "prospect",
      entityId: match.id,
      entityLabel: match.fullName,
      branchId: match.branchId,
      metadata: {
        requestId: created.id,
        phone: input.phone,
        requesterBranchId: input.branchId,
        requesterBranchName: input.branchName,
      },
    });

    const title = `${ctx.user.name} (${input.branchName}) quiere registrar un cliente de otro vendedor`;
    await notify(
      tx,
      ctx.tenantId,
      recipients.map((userId) => ({
        userId,
        kind: DUPLICATE_REQUESTED_KIND,
        title: title.slice(0, 160),
        body: `Tel. ${input.phone}: ya es el ${formatFolio(match.folio)} ${match.fullName} · ${match.branchName} · ${match.assignedUserName ?? "sin asignar"}. Cuando lleguen a un acuerdo, autorícenlo en Autorizaciones.`,
        href: "/authorizations#duplicates-title",
        dedupeKey: duplicateNoticeKey(created.id),
      })),
    );
  });
}
