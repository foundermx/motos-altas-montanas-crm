"use server";

import { eq } from "drizzle-orm";

import { db } from "@/db/client";
import { verifications } from "@/db/schema/auth";
import { runPublicAction } from "@/lib/actions/run-action";
import { auth } from "@/lib/auth/auth";
import { passwordResetIdentifier } from "@/lib/auth/password-reset";
import { sendPasswordResetEmail } from "@/lib/auth/password-reset-email";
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

        // We send the email ourselves instead of `requestPasswordResetEmailOTP`: Better Auth runs
        // its send hook through `runInBackgroundOrAwait`, which swallows errors, so a rejected
        // email looked like success and nobody was told.
        const otp = await auth.api.createVerificationOTP({
          body: { email, type: "forget-password" },
        });
        try {
          await sendPasswordResetEmail(email, otp);
        } catch (error) {
          console.error("[password-reset] could not send the code", error);
          // Drop the unsent code so the cooldown does not block an immediate retry.
          await db
            .delete(verifications)
            .where(eq(verifications.identifier, passwordResetIdentifier(email)));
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
