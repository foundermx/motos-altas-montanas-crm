/**
 * WhatsApp integration boundary.
 *
 * Phase 1 ships WITHOUT a real messaging provider (no credentials/templates defined yet).
 * The CRM core only depends on this interface; a concrete provider (e.g. Meta Cloud API,
 * Twilio) can be added under this folder and selected via `WHATSAPP_PROVIDER` without
 * touching domain code.
 */
export type WhatsAppMessage = {
  /** E.164 or local phone as stored on the prospect. Providers normalize as needed. */
  to: string;
  text: string;
  /** Optional provider template id — required by most providers for business-initiated messages. */
  templateId?: string;
  variables?: Record<string, string>;
};

export type WhatsAppSendResult =
  { status: "sent"; providerMessageId: string } | { status: "unavailable"; reason: string };

export interface WhatsAppProvider {
  readonly name: string;
  send(message: WhatsAppMessage): Promise<WhatsAppSendResult>;
}
