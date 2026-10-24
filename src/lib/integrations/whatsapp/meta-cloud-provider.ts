import "server-only";

import type { WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from "./provider";

export type MetaCloudConfig = {
  token: string;
  phoneNumberId: string;
  apiVersion: string;
  language: string;
  defaultCountryCode: string;
};

/** Meta expects international digits without "+": 10-digit local numbers get the country code. */
export function toWhatsAppRecipient(phone: string, defaultCountryCode: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return digits.length === 10 ? `${defaultCountryCode}${digits}` : digits;
}

/** Body of a template message for the Cloud API `/{phone-number-id}/messages` endpoint. */
export function buildTemplatePayload(message: WhatsAppMessage, to: string, language: string) {
  const components: unknown[] = [];
  if (message.bodyParams?.length) {
    components.push({
      type: "body",
      parameters: message.bodyParams.map((text) => ({ type: "text", text })),
    });
  }
  if (message.buttonUrlSuffix) {
    components.push({
      type: "button",
      sub_type: "url",
      index: "0",
      parameters: [{ type: "text", text: message.buttonUrlSuffix }],
    });
  }
  return {
    messaging_product: "whatsapp",
    to,
    type: "template",
    template: { name: message.templateId, language: { code: language }, components },
  };
}

/**
 * Meta WhatsApp Cloud API (WhatsApp Business, no intermediaries). Business-initiated messages
 * must use an APPROVED template, so `templateId` is required; free text is not sent.
 */
export function createMetaCloudProvider(config: MetaCloudConfig): WhatsAppProvider {
  return {
    name: "meta",
    async send(message): Promise<WhatsAppSendResult> {
      if (!message.templateId) {
        return { status: "unavailable", reason: "Meta requiere una plantilla aprobada" };
      }
      const to = toWhatsAppRecipient(message.to, config.defaultCountryCode);
      if (!to) return { status: "failed", reason: "Número de WhatsApp inválido" };
      try {
        const res = await fetch(
          `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${config.token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(buildTemplatePayload(message, to, config.language)),
          },
        );
        const data = (await res.json().catch(() => ({}))) as {
          messages?: { id: string }[];
          error?: { message?: string };
        };
        if (!res.ok || !data.messages?.[0]) {
          return { status: "failed", reason: data.error?.message ?? `HTTP ${res.status}` };
        }
        return { status: "sent", providerMessageId: data.messages[0].id };
      } catch (e) {
        return { status: "failed", reason: e instanceof Error ? e.message : String(e) };
      }
    },
  };
}
