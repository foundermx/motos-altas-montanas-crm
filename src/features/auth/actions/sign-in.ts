"use server";

import { APIError } from "better-auth";
import { headers } from "next/headers";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";
import { safeNextPath } from "@/lib/auth/next-path";
import { INACTIVE_MEMBER_CODE, INACTIVE_MEMBER_MESSAGE } from "@/lib/auth/membership-gate";
import type { ActionResult } from "@/lib/actions/action-result";

import { signInSchema } from "../schemas/sign-in-schema";

/**
 * The result plus the email that was typed. If the form is sent before the page hydrates
 * (a slow phone, "Go" on the keyboard), the browser posts it natively and the page comes back
 * re-rendered from scratch: without this the error showed up over an empty form. The password
 * is never echoed back. "Recordarme" comes back too: React also resets uncontrolled fields after
 * each attempt, and an unchecked box must not quietly turn checked again.
 */
export type SignInState = ActionResult<{ redirectTo: string }> & {
  email?: string;
  rememberMe?: boolean;
};

/**
 * Email + password sign-in. Runs outside `runAction` because there is no tenant context yet.
 * Cookies are set by Better Auth's `nextCookies` plugin.
 */
export async function signIn(_prev: SignInState | null, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").slice(0, 320);
  // Unchecked "Recordarme": browser-session cookie (Better Auth caps that session at 1 day).
  const rememberMe = formData.get("rememberMe") === "on";
  return { ...(await attempt(formData, rememberMe)), email, rememberMe };
}

async function attempt(
  formData: FormData,
  rememberMe: boolean,
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    const flat = z.flattenError(parsed.error);
    return {
      status: "error",
      error: { code: "VALIDATION", message: "Revisa los campos", fieldErrors: flat.fieldErrors },
    } satisfies ActionResult<{ redirectTo: string }>;
  }

  try {
    await auth.api.signInEmail({
      body: { email: parsed.data.email, password: parsed.data.password, rememberMe },
      headers: await headers(),
    });
    // Back to the page that sent here (checked again: the form field is client input).
    const redirectTo = safeNextPath(formData.get("next")) ?? "/";
    return { status: "success", data: { redirectTo } } satisfies ActionResult<{
      redirectTo: string;
    }>;
  } catch (error) {
    if (error instanceof APIError) {
      // Right password, deactivated member: say why instead of "incorrect".
      if (error.body?.code === INACTIVE_MEMBER_CODE) {
        return {
          status: "error",
          error: { code: "FORBIDDEN", message: INACTIVE_MEMBER_MESSAGE },
        } satisfies ActionResult<{ redirectTo: string }>;
      }
      return {
        status: "error",
        error: { code: "UNAUTHENTICATED", message: "Correo o contraseña incorrectos" },
      } satisfies ActionResult<{ redirectTo: string }>;
    }
    console.error("[sign-in]", error);
    return {
      status: "error",
      error: { code: "INTERNAL", message: "No se pudo iniciar sesión. Intenta de nuevo." },
    } satisfies ActionResult<{ redirectTo: string }>;
  }
}
