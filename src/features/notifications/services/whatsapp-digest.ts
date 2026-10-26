import type { WhatsAppMessage } from "@/lib/integrations/whatsapp/provider";

export type DigestInput = {
  name: string;
  dueToday: number;
  overdue: number;
  /** First prospect names due today. */
  todayNames: string[];
  /** Managers: team members with overdue follow-ups, e.g. "Luis (3)". */
  teamLate: string[];
};

/** Path the template's URL button appends to the app URL. */
export const DIGEST_LINK_PATH = "follow-ups";

/** Nothing to tell ⇒ no message. */
export function hasDigestContent(d: DigestInput): boolean {
  return d.dueToday > 0 || d.overdue > 0 || d.teamLate.length > 0;
}

/**
 * Daily 8:00 WhatsApp digest. Meta only delivers business-initiated messages through an
 * approved template, so the content travels as ordered body params:
 *   {{1}} first name · {{2}} due today · {{3}} overdue · {{4}} detail (names / team)
 * plus a URL button whose suffix opens the agenda. `text` is the same content for logs/tests.
 */
export function buildDailyDigest(d: DigestInput, to: string, templateId: string): WhatsAppMessage {
  const firstName = d.name.split(" ")[0] ?? d.name;
  const detail =
    [
      d.todayNames.length ? `Hoy: ${d.todayNames.join(", ")}` : null,
      d.teamLate.length ? `Equipo con vencidos: ${d.teamLate.join(", ")}` : null,
    ]
      .filter(Boolean)
      .join(". ") || "Sin detalle";
  const text = `Hola ${firstName}. Hoy tienes ${d.dueToday} seguimiento(s) y ${d.overdue} vencido(s). ${detail}.`;
  return {
    to,
    text,
    templateId,
    bodyParams: [firstName, String(d.dueToday), String(d.overdue), detail],
    buttonUrlSuffix: DIGEST_LINK_PATH,
  };
}
