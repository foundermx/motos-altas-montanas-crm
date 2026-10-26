import "server-only";

import { env } from "@/lib/env";

import { createMetaCloudProvider } from "./meta-cloud-provider";
import { noneWhatsAppProvider } from "./none-provider";
import type { WhatsAppProvider } from "./provider";

export type { WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from "./provider";

/** Resolved from env. `meta` without token/phone id degrades to "none" (nothing is sent). */
export function getWhatsAppProvider(): WhatsAppProvider {
  switch (env.WHATSAPP_PROVIDER) {
    case "meta":
      if (env.META_WHATSAPP_TOKEN && env.META_WHATSAPP_PHONE_NUMBER_ID) {
        return createMetaCloudProvider({
          token: env.META_WHATSAPP_TOKEN,
          phoneNumberId: env.META_WHATSAPP_PHONE_NUMBER_ID,
          apiVersion: env.META_WHATSAPP_API_VERSION,
          language: env.META_WHATSAPP_TEMPLATE_LANG,
          defaultCountryCode: env.WHATSAPP_DEFAULT_COUNTRY_CODE,
        });
      }
      return noneWhatsAppProvider;
    case "none":
    default:
      return noneWhatsAppProvider;
  }
}

/** Template used for the daily digest (undefined until Meta approves one). */
export function whatsAppDigestTemplate(): string | undefined {
  return env.META_WHATSAPP_DIGEST_TEMPLATE;
}
