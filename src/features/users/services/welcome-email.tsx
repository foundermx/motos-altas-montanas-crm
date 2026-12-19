import "server-only";

import { Button, Section, Text } from "react-email";

import { appBaseURL } from "@/lib/auth/base-url";
import { getEmailProvider, type EmailMessage } from "@/lib/integrations/email";
import { EmailLayout, emailColors, emailText, renderEmail } from "@/lib/integrations/email/layout";

type WelcomeEmailInput = {
  to: string;
  name: string;
  tenantName: string;
  loginUrl: string;
  /** New person: link to set their own password. */
  inviteUrl?: string | null;
};

/**
 * Sent when someone is given access to a tenant. It never carries a password: a new person gets
 * the invitation link to create theirs; an existing identity keeps the one it had.
 */
export async function buildWelcomeEmail({
  to,
  name,
  tenantName,
  loginUrl,
  inviteUrl,
}: WelcomeEmailInput): Promise<EmailMessage> {
  const subject = `Ya tienes acceso al CRM de ${tenantName}`;
  const url = inviteUrl ?? loginUrl;
  const passwordHint = inviteUrl
    ? "El enlace sirve una vez y vence en 72 horas. Si venció, pide otro a quien te dio de alta."
    : "Si no recuerdas tu contraseña usa “¿Olvidaste tu contraseña?” en la pantalla de inicio.";
  const callToAction = inviteUrl ? "Crear mi contraseña" : "Entrar al CRM";
  const text = [
    `Hola ${name},`,
    "",
    `Te dieron acceso al CRM de ${tenantName}.`,
    "",
    `${callToAction}: ${url}`,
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
        href={url}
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
        {callToAction}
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
