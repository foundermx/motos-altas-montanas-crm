"use server";

import { runPublicAction } from "@/lib/actions/run-action";
import { auth } from "@/lib/auth/auth";
import { AppError } from "@/lib/errors/app-error";
import { isEmailDeliveryAvailable } from "@/lib/integrations/email";

import { findResetEligibleUser, wasResetCodeSentRecently } from "../queries/password-reset";
import { requestPasswordResetSchema } from "../schemas/password-reset-schema";

/**
 * Step 1 of "¿Olvidaste tu contraseña?": emails a one-time code. The answer is the same whether
 * or not the address belongs to someone (no account enumeration); only people with an active
 * membership get an email, at most one per cooldown window.
 */
export async function requestPasswordReset(input: unknown) {
  return runPublicAction(
    {
      schema: requestPasswordResetSchema,
      handler: async ({ email }) => {
        if (!isEmailDeliveryAvailable()) {
          throw AppError.businessRule(
            "La recuperación por correo no está disponible. Pide a un administrador que te asigne una contraseña nueva.",
          );
        }

        const user = await findResetEligibleUser(email);
        if (!user || (await wasResetCodeSentRecently(email))) return { email };

        try {
          await auth.api.requestPasswordResetEmailOTP({ body: { email } });
        } catch (error) {
          console.error("[password-reset] could not send the code", error);
          throw AppError.businessRule(
            "No pudimos enviar el código. Intenta de nuevo en unos minutos.",
          );
        }
        return { email };
      },
    },
    input,
  );
}
