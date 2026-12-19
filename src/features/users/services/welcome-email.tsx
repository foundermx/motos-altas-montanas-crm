import "server-only";

import { Button, Section, Text } from "react-email";

import { appBaseURL } from "@/lib/auth/base-url";
import { getEmailProvider, type EmailMessage } from "@/lib/integrations/email";
import { EmailLayout, emailColors, emailText, renderEmail } from "@/lib/integrations/email/layout";

type WelcomeEmailInput = { to: string; name: string; tenantName: string; loginUrl: string };

/**
 * Sent when someone is given access to a tenant. It never carries the password: the person gets
 * it from whoever added them, or sets one with "¿Olvidaste tu contraseña?". Works for a brand-new
 * identity and for an existing one that keeps its current password.
 */
export async function buildWelcomeEmail({
  to,
  name,
  tenantName,
  loginUrl,
}: WelcomeEmailInput): Promise<EmailMessage> {
  const subject = `Ya tienes acceso al CRM de ${tenantName}`;
  const passwordHint =
    "Si no tienes tu contraseña, pídela a quien te dio de alta o usa “¿Olvidaste tu contraseña?” en la pantalla de inicio.";
  const text = [
    `Hola ${name},`,
    "",
    `Te dieron acceso al CRM de ${tenantName}.`,
    "",
    `Entra aquí: ${loginUrl}`,
    `Tu usuario es este correo: ${to}`,
    "",
    passwordHint,
  ].join("\n");
  const html = await renderEmail(
    <EmailLayout
      brandName={tenantName}
      preview={`Entra con tu correo: ${to}`}
      title={`Hola ${name}, ya tienes acceso`}
    >
      <Text style={emailText.body}>
        Te dieron acceso al CRM de <strong>{tenantName}</strong>.
      </Text>
      <Section
        style={{
          margin: "0 0 24px",
          padding: "14px 18px",
          backgroundColor: emailColors.tint,
          border: `1px solid ${emailColors.tintBorder}`,
          borderRadius: 14,
        }}
      >
        <Text style={emailText.note}>Tu usuario</Text>
        <Text style={{ ...emailText.body, margin: 0, fontWeight: 700, wordBreak: "break-word" }}>
          {to}
        </Text>
      </Section>
      <Button
        href={loginUrl}
        style={{
          display: "block",
          margin: "0 0 24px",
          padding: "15px 24px",
          backgroundColor: emailColors.primary,
          borderRadius: 12,
          fontSize: 16,
          fontWeight: 700,
          textAlign: "center",
          color: emailColors.text,
        }}
      >
        Entrar al CRM
      </Button>
      <Text style={emailText.note}>{passwordHint}</Text>
    </EmailLayout>,
  );
  return { to, subject, text, html };
}

/** Never throws: a failed email must not undo the user creation. Returns whether it went out. */
export async function sendWelcomeEmail(
  input: Omit<WelcomeEmailInput, "loginUrl">,
): Promise<boolean> {
  const result = await getEmailProvider().send(
    await buildWelcomeEmail({ ...input, loginUrl: `${appBaseURL}/login` }),
  );
  if (result.status !== "sent") {
    console.error(`[welcome-email] not sent to ${input.to} (${result.status}): ${result.reason}`);
    return false;
  }
  return true;
}
