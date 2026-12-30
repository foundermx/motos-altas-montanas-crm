import "server-only";

import type { DbExecutor } from "@/db/client";
import { AppError } from "@/lib/errors/app-error";
import { canAccessBranch, type ScopeActor } from "@/lib/permissions/scope";
import type { TenantContext } from "@/lib/tenant/types";
import {
  getPhoneDuplicateGate,
  type PhoneDuplicateGate,
} from "@/features/duplicate-requests/services/duplicate-gate";

import { formatFolio } from "../prospect-labels";
import {
  findProspectDuplicates,
  lockProspectPhone,
  type DuplicateMatch,
} from "../queries/find-prospect-duplicates";

/** Details only for matches the actor can see; another branch's lead is not their business. */
export function describeMatch(actor: ScopeActor, m: DuplicateMatch): string {
  if (!canAccessBranch(actor, m.branchId)) return "en otra sucursal";
  return `${formatFolio(m.folio)} ${m.fullName} · ${m.branchName}${m.assignedUserName ? ` · ${m.assignedUserName}` : ""}`;
}

/**
 * Tenant-wide duplicate rules (run inside the write transaction):
 *  - same phone ⇒ VALIDATION on `phone` (hard block, every branch). With `agreement` (creating a
 *    lead) a phone that is ANOTHER seller's lead goes through the agreement gate instead: an
 *    approved request or an authorizer's own «Llegamos a un acuerdo» lets it pass, otherwise the
 *    gate comes back `blocked` and the caller opens the request (nothing was written yet);
 *  - same full name ⇒ CONFLICT on `firstName` unless the user confirmed (homonyms exist).
 * Returns the name matches the user confirmed, for the history (44), and the phone gate.
 */
export async function assertNoDuplicateProspect(
  tx: DbExecutor,
  ctx: TenantContext,
  input: {
    phoneNormalized: string | null;
    phone: string;
    firstName: string;
    lastName: string | null;
    confirmDuplicateName: boolean;
    /** Edits that keep the phone skip its check (legacy duplicates stay editable). */
    phoneUnchanged?: boolean;
    /** Only when creating: who the new lead is for, and whether the actor pressed the button. */
    agreement?: { assigneeUserId: string | null; confirmed: boolean };
  },
  excludeId?: string,
): Promise<{ homonyms: DuplicateMatch[]; phoneGate: PhoneDuplicateGate }> {
  const none = { kind: "none" } as const;
  const checkPhone = Boolean(input.phoneNormalized) && !input.phoneUnchanged;
  if (checkPhone && input.phoneNormalized) {
    await lockProspectPhone(tx, ctx.tenantId, input.phoneNormalized);
  }
  if (!checkPhone && input.confirmDuplicateName) return { homonyms: [], phoneGate: none };
  const dup = await findProspectDuplicates(
    ctx,
    { ...input, phone: checkPhone ? input.phone : null },
    { excludeId, executor: tx },
  );

  let phoneGate: PhoneDuplicateGate = none;
  if (dup.phone) {
    phoneGate = input.agreement
      ? await getPhoneDuplicateGate(
          ctx,
          dup.phones,
          input.phoneNormalized,
          input.agreement.assigneeUserId,
          tx,
        )
      : { kind: "own", match: dup.phone };
    if (phoneGate.kind === "own") {
      throw AppError.validation("Este teléfono ya está registrado", {
        phone: [`Ya registrado: ${describeMatch(ctx, dup.phone)}`],
      });
    }
    if (phoneGate.kind === "can_agree" && !input.agreement?.confirmed) {
      throw new AppError("CONFLICT", "Este cliente ya lo atiende otro vendedor", {
        fieldErrors: { phone: [`Ya lo atiende otro vendedor: ${describeMatch(ctx, dup.phone)}`] },
      });
    }
    if (phoneGate.kind === "blocked") return { homonyms: [], phoneGate };
  }
  if (dup.name.length > 0 && !input.confirmDuplicateName) {
    throw new AppError("CONFLICT", "Ya existe un prospecto con el mismo nombre", {
      fieldErrors: { firstName: dup.name.map((m) => `Mismo nombre: ${describeMatch(ctx, m)}`) },
    });
  }
  return { homonyms: dup.name, phoneGate };
}

/** "#7 Andrea Rivas Molina" for the history; another branch's lead only by folio. */
export function homonymLabel(actor: ScopeActor, matches: DuplicateMatch[]): string {
  return matches
    .map((m) =>
      canAccessBranch(actor, m.branchId)
        ? `${formatFolio(m.folio)} ${m.fullName}`
        : `${formatFolio(m.folio)} (otra sucursal)`,
    )
    .join(", ");
}
