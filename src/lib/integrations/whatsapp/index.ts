import "server-only";

import { env } from "@/lib/env";

import { noneWhatsAppProvider } from "./none-provider";
import type { WhatsAppProvider } from "./provider";

export type { WhatsAppMessage, WhatsAppProvider, WhatsAppSendResult } from "./provider";

/** Resolved once from env. Add real providers here when credentials/templates exist. */
export function getWhatsAppProvider(): WhatsAppProvider {
  switch (env.WHATSAPP_PROVIDER) {
    case "none":
    default:
      return noneWhatsAppProvider;
  }
}
