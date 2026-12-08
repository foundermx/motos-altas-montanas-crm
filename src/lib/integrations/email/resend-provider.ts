import "server-only";

import type { EmailMessage, EmailProvider, EmailSendResult } from "./provider";

export type ResendConfig = { apiKey: string; from: string };

/** Body for Resend's `POST /emails` (plain REST, no SDK). */
export function buildResendPayload(message: EmailMessage, from: string) {
  return {
    from,
    to: [message.to],
    subject: message.subject,
    text: message.text,
    html: message.html,
  };
}

/** Resend (https://resend.com). `from` must belong to a domain verified in the Resend account. */
export function createResendProvider(config: ResendConfig): EmailProvider {
  return {
    name: "resend",
    async send(message): Promise<EmailSendResult> {
      try {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(buildResendPayload(message, config.from)),
          signal: AbortSignal.timeout(10_000),
        });
        const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
        if (!res.ok || !data.id) {
          return { status: "failed", reason: data.message ?? `HTTP ${res.status}` };
        }
        return { status: "sent", providerMessageId: data.id };
      } catch (e) {
        return { status: "failed", reason: e instanceof Error ? e.message : String(e) };
      }
    },
  };
}
