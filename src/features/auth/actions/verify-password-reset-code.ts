"use server";

import { APIError } from "better-auth";

import { runPublicAction } from "@/lib/actions/run-action";
import { auth } from "@/lib/auth/auth";

import { verifyPasswordResetCodeSchema } from "../schemas/password-reset-schema";
import { passwordResetErrorFromCode } from "../services/password-reset-errors";

/**
 * Step 2: checks the emailed code without consuming it (the final reset verifies it again).
 * Each wrong guess counts toward the per-code attempt limit enforced by Better Auth.
 */
export async function verifyPasswordResetCode(input: unknown) {
  return runPublicAction(
    {
      schema: verifyPasswordResetCodeSchema,
      handler: async ({ email, code }) => {
        try {
          await auth.api.checkVerificationOTP({
            body: { email, otp: code, type: "forget-password" },
          });
        } catch (error) {
          if (error instanceof APIError) throw passwordResetErrorFromCode(error.body?.code);
          throw error;
        }
        return { email };
      },
    },
    input,
  );
}
