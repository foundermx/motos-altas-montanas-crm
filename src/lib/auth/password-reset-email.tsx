import "server-only";

import { Section, Text } from "react-email";

import { branding } from "@/lib/branding";
import { getEmailProvider, type EmailMessage } from "@/lib/integrations/email";
import { EmailLayout, emailColors, emailText, renderEmail } from "@/lib/integrations/email/layout";

import { PASSWORD_RESET_CODE_TTL_SECONDS } from "./password-reset";

/** Email with the reset code. The app name comes from deployment branding (pre-auth screen). */
export async function buildPasswordResetEmail(
  to: string,
  code: string,
  appName: string,
): Promise<EmailMessage> {
  const minutes = Math.round(PASSWORD_RESET_CODE_TTL_SECONDS / 60);
  const subject = `${code} es tu código para restablecer tu contraseña`;
  const text = [
    "Hola,",
    "",
    `Recibimos una solicitud para restablecer la contraseña de tu cuenta en ${appName}.`,
    "",
    `Tu código es: ${code}`,
    "",
    `Vence en ${minutes} minutos. Si no fuiste tú, ignora este correo: tu contraseña no cambia.`,
  ].join("\n");
  const html = await renderEmail(
    <EmailLayout
      brandName={appName}
      preview={`Vence en ${minutes} minutos.`}
      title="Restablece tu contraseña"
    >
      <Text style={emailText.body}>
        Escribe este código en la pantalla de inicio de sesión para crear una contraseña nueva:
      </Text>
      <Section
        style={{
          margin: "0 0 24px",
          backgroundColor: emailColors.tint,
          border: `1px solid ${emailColors.tintBorder}`,
          borderRadius: 14,
        }}
      >
        {/* The left padding balances the letter spacing after the last digit. */}
        <Text
          style={{
            margin: 0,
            padding: "20px 0 20px 10px",
            fontSize: 38,
            lineHeight: "44px",
            fontWeight: 700,
            letterSpacing: 10,
            textAlign: "center",
            color: emailColors.text,
          }}
        >
          {code}
        </Text>
      </Section>
      <Text style={emailText.note}>
        Vence en {minutes} minutos. Si no fuiste tú, ignora este correo: tu contraseña no cambia.
      </Text>
    </EmailLayout>,
  );
  return { to, subject, text, html };
}

/** Throws if the provider cannot deliver, so the request action can tell the user. */
export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  const result = await getEmailProvider().send(
    await buildPasswordResetEmail(to, code, branding.appName),
  );
  if (result.status !== "sent") {
    throw new Error(`[password-reset] email not sent (${result.status}): ${result.reason}`);
  }
}
