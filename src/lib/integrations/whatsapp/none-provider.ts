import type { WhatsAppProvider } from "./provider";

/** Default provider: no external sending. Keeps the integration explicit instead of silent. */
export const noneWhatsAppProvider: WhatsAppProvider = {
  name: "none",
  async send() {
    return { status: "unavailable", reason: "No hay un proveedor de WhatsApp configurado" };
  },
};
