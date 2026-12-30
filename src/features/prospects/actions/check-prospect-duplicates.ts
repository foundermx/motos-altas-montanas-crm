"use server";

import { getPhoneDuplicateGate } from "@/features/duplicate-requests/services/duplicate-gate";
import { runAction } from "@/lib/actions/run-action";
import { getDataScope } from "@/lib/permissions/scope";
import { normalizePhone } from "@/lib/utils/phone";

import { findProspectDuplicates } from "../queries/find-prospect-duplicates";
import { checkProspectDuplicatesSchema } from "../schemas/prospect-schema";
import { describeMatch } from "../services/assert-no-duplicates";

/**
 * What the form shows under the phone:
 *  - taken: plain block (own lead, or editing to a phone already in use);
 *  - blocked / pending: another seller's client, the managers must agree (pending = already told);
 *  - approved: they agreed, it can be saved;
 *  - can_agree: the actor may press «Llegamos a un acuerdo».
 */
export type PhoneDuplicateStatus = "taken" | "blocked" | "pending" | "approved" | "can_agree";

/** Immediate feedback while filling the form; the create/update actions re-check on save. */
export async function checkProspectDuplicates(input: unknown) {
  return runAction(
    {
      schema: checkProspectDuplicatesSchema,
      permission: "prospects:view",
      handler: async ({ input, ctx }) => {
        const dup = await findProspectDuplicates(ctx, input, { excludeId: input.excludeId });
        let phoneStatus: PhoneDuplicateStatus | null = null;
        if (dup.phone) {
          // Edits keep today's plain block; the agreement is only for registering a new lead.
          const gate = input.excludeId
            ? null
            : await getPhoneDuplicateGate(
                ctx,
                dup.phones,
                normalizePhone(input.phone),
                getDataScope(ctx).kind === "own" ? ctx.userId : (input.assignedUserId ?? null),
              );
          phoneStatus =
            !gate || gate.kind === "own" || gate.kind === "none"
              ? "taken"
              : gate.kind === "blocked"
                ? gate.pending
                  ? "pending"
                  : "blocked"
                : gate.kind;
        }
        return {
          phone: dup.phone ? describeMatch(ctx, dup.phone) : null,
          phoneStatus,
          name: dup.name.map((m) => describeMatch(ctx, m)),
        };
      },
    },
    input,
  );
}
