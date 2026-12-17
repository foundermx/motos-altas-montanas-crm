import "server-only";

import { env } from "@/lib/env";

import type { EmailProvider } from "./provider";
import { createResendProvider } from "./resend-provider";

export type { EmailMessage, EmailProvider, EmailSendResult } from "./provider";

/** Development without Resend: the email is printed in the `next dev` terminal. */
const consoleEmailProvider: EmailProvider = {
  name: "console",
  async send(message) {
    console.info(`[email:console] to=${message.to} · ${message.subject}\n${message.text}`);
    return { status: "sent", providerMessageId: "console" };
  },
};

/** Production without Resend: nothing is sent (and codes are never written to the logs). */
const noneEmailProvider: EmailProvider = {
  name: "none",
  async send() {
    return { status: "unavailable", reason: "No hay un proveedor de correo configurado" };
  },
};

/** Resend when `RESEND_API_KEY` + `EMAIL_FROM` are set; otherwise console (dev) or none (prod). */
export function getEmailProvider(): EmailProvider {
  if (env.EMAIL_PROVIDER === "console") return consoleEmailProvider;
  if (env.RESEND_API_KEY && env.EMAIL_FROM) {
    return createResendProvider({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM });
  }
  return env.NODE_ENV === "production" ? noneEmailProvider : consoleEmailProvider;
}

/** Whether features that depend on email (self-service password reset) can be offered. */
export function isEmailDeliveryAvailable(): boolean {
  return getEmailProvider().name !== "none";
}

/** For user-provided values (names) interpolated into an email's HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
