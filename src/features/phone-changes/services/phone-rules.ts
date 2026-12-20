import { can } from "@/lib/permissions/can";
import type { Role } from "@/lib/permissions/roles";
import { normalizePhone } from "@/lib/utils/phone";

/**
 * Who changes their own WhatsApp number without asking: holders of `profile:change_phone`
 * (everyone but sellers), and anyone who has none yet (a seller captures it once). Afterwards a
 * seller asks for the change (`requestPhoneChange`) and an approver decides.
 */
export function canSetOwnPhoneDirectly(
  actor: { role: Role },
  currentPhone: string | null,
): boolean {
  return can(actor, "profile:change_phone") || !normalizePhone(currentPhone);
}

/** Same number however it was typed ("+52 271 123 4567" = "2711234567"). */
export function samePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  return normalizePhone(a) === normalizePhone(b);
}

/**
 * The notice each approver gets for a request is tied to it by `dedupeKey`: deciding the request
 * rewrites it with the outcome for everyone who got it (same as authorization requests, ADR 016).
 */
export const PHONE_CHANGE_REQUESTED_KIND = "phone_change_requested";

export function phoneChangeNoticeKey(requestId: string): string {
  return `phone-change:${requestId}`;
}

/** `notifications.title` is varchar(160). */
const TITLE_MAX = 160;

/** What the approvers' notice says once decided: "Cambio de WhatsApp de Ana aprobado por Rafa". */
export function resolvedPhoneChangeNotice(input: {
  requesterName: string;
  deciderName: string;
  approved: boolean;
  requestedPhone: string;
}): { title: string; body: string } {
  const verdict = input.approved ? "aprobado" : "rechazado";
  const title = `Cambio de WhatsApp de ${input.requesterName} ${verdict} por ${input.deciderName}`;
  return {
    title: title.length > TITLE_MAX ? `${title.slice(0, TITLE_MAX - 1)}…` : title,
    body: input.approved
      ? `Aprobado por ${input.deciderName}. Su número ahora es ${input.requestedPhone}.`
      : `Rechazado por ${input.deciderName}. Conserva su número actual.`,
  };
}
