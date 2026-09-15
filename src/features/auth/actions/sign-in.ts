"use server";

import { APIError } from "better-auth";
import { headers } from "next/headers";
import { z } from "zod";

import { auth } from "@/lib/auth/auth";
import type { ActionResult } from "@/lib/actions/action-result";

import { signInSchema } from "../schemas/sign-in-schema";

/**
 * Email + password sign-in. Runs outside `runAction` because there is no tenant context yet.
 * Cookies are set by Better Auth's `nextCookies` plugin.
 */
export async function signIn(
  _prev: ActionResult<{ redirectTo: string }> | null,
  formData: FormData,
) {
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
      body: { email: parsed.data.email, password: parsed.data.password },
      headers: await headers(),
    });
    return { status: "success", data: { redirectTo: "/" } } satisfies ActionResult<{
      redirectTo: string;
    }>;
  } catch (error) {
    if (error instanceof APIError) {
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
