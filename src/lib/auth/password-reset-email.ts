import "server-only";

import { branding } from "@/lib/branding";
import { getEmailProvider, type EmailMessage } from "@/lib/integrations/email";

import { PASSWORD_RESET_CODE_TTL_SECONDS } from "./password-reset";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Email with the reset code. The app name comes from deployment branding (pre-auth screen). */
export function buildPasswordResetEmail(to: string, code: string, appName: string): EmailMessage {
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
  const name = escapeHtml(appName);
  const html = `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px">
      <tr>
        <td style="padding:32px">
          <p style="margin:0 0 8px;font-size:14px;color:#71717a">${name}</p>
          <h1 style="margin:0 0 16px;font-size:20px">Restablece tu contraseña</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.5">Usa este código en la pantalla de inicio de sesión para crear una contraseña nueva:</p>
          <p style="margin:0 0 24px;font-size:32px;font-weight:bold;letter-spacing:8px;text-align:center">${escapeHtml(code)}</p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#71717a">Vence en ${minutes} minutos. Si no fuiste tú, ignora este correo: tu contraseña no cambia.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  return { to, subject, text, html };
}

/** Throws if the provider cannot deliver, so the request action can tell the user. */
export async function sendPasswordResetEmail(to: string, code: string): Promise<void> {
  const result = await getEmailProvider().send(buildPasswordResetEmail(to, code, branding.appName));
  if (result.status !== "sent") {
    throw new Error(`[password-reset] email not sent (${result.status}): ${result.reason}`);
  }
}
