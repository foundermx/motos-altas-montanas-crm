import "server-only";

import { escapeHtml, getEmailProvider, type EmailMessage } from "@/lib/integrations/email";

import { appUrl } from "./invites";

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
export function buildWelcomeEmail({
  to,
  name,
  tenantName,
  loginUrl,
  inviteUrl,
}: WelcomeEmailInput): EmailMessage {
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
  const html = `<!DOCTYPE html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#18181b">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px">
      <tr>
        <td style="padding:32px">
          <p style="margin:0 0 8px;font-size:14px;color:#71717a">${escapeHtml(tenantName)}</p>
          <h1 style="margin:0 0 16px;font-size:20px">Hola ${escapeHtml(name)}, ya tienes acceso al CRM</h1>
          <p style="margin:0 0 24px;font-size:15px;line-height:1.5">Entra con este correo: <strong>${escapeHtml(to)}</strong></p>
          <p style="margin:0 0 24px;text-align:center">
            <a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 24px;background:#FE7E01;color:#18181b;font-weight:bold;text-decoration:none;border-radius:10px">${callToAction}</a>
          </p>
          <p style="margin:0;font-size:13px;line-height:1.5;color:#71717a">${passwordHint}</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
  return { to, subject, text, html };
}

/** Never throws: a failed email must not undo the user creation. Returns whether it went out. */
export async function sendWelcomeEmail(
  input: Omit<WelcomeEmailInput, "loginUrl">,
): Promise<boolean> {
  const result = await getEmailProvider().send(
    buildWelcomeEmail({ ...input, loginUrl: appUrl("/login") }),
  );
  if (result.status !== "sent") {
    console.error(`[welcome-email] not sent to ${input.to} (${result.status}): ${result.reason}`);
    return false;
  }
  return true;
}
