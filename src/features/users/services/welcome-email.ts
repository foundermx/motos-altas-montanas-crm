import "server-only";

import { resolveAuthBaseURL } from "@/lib/auth/auth";
import { env } from "@/lib/env";
import { escapeHtml, getEmailProvider, type EmailMessage } from "@/lib/integrations/email";

type WelcomeEmailInput = { to: string; name: string; tenantName: string; loginUrl: string };

/**
 * Sent when someone is given access to a tenant. It never carries the password: the person gets
 * it from whoever added them, or sets one with "¿Olvidaste tu contraseña?". Works for a brand-new
 * identity and for an existing one that keeps its current password.
 */
export function buildWelcomeEmail({
  to,
  name,
  tenantName,
  loginUrl,
}: WelcomeEmailInput): EmailMessage {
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
            <a href="${escapeHtml(loginUrl)}" style="display:inline-block;padding:12px 24px;background:#FE7E01;color:#18181b;font-weight:bold;text-decoration:none;border-radius:10px">Entrar al CRM</a>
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
  const baseUrl = resolveAuthBaseURL({
    vercelEnv: env.VERCEL_ENV,
    vercelUrl: env.VERCEL_URL,
    betterAuthUrl: env.BETTER_AUTH_URL,
  });
  const result = await getEmailProvider().send(
    buildWelcomeEmail({ ...input, loginUrl: `${baseUrl}/login` }),
  );
  if (result.status !== "sent") {
    console.error(`[welcome-email] not sent to ${input.to} (${result.status}): ${result.reason}`);
    return false;
  }
  return true;
}
