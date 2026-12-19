"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { db } from "@/db/client";
import { consumeInvite, findInvite } from "@/features/users/services/invites";
import { passwordSchema } from "@/features/users/schemas/user-schema";
import type { ActionResult } from "@/lib/actions/action-result";
import { auth } from "@/lib/auth/auth";
import { setUserPassword } from "@/lib/auth/set-user-password";

const schema = z.object({ token: z.string(), password: passwordSchema });

const EXPIRED = "Este enlace ya se usó o venció. Pide uno nuevo a quien te invitó.";

/**
 * Sets the first password from an invitation and signs in. Outside `runAction` because there is no
 * tenant context yet: the link itself is the authorization (`findInvite`), and it works once.
 */
export async function acceptInvite(input: unknown): Promise<ActionResult<{ ok: true }>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const { fieldErrors } = z.flattenError(parsed.error);
    return {
      status: "error",
      error: { code: "VALIDATION", message: "Revisa los campos", fieldErrors },
    };
  }
  const { token, password } = parsed.data;
  try {
    const invite = await findInvite(token);
    if (!invite || !(await consumeInvite(db, token, invite.userId))) {
      return { status: "error", error: { code: "BUSINESS_RULE", message: EXPIRED } };
    }
    await setUserPassword(invite.userId, password, { temporary: false });
    await auth.api.signInEmail({
      body: { email: invite.email, password },
      headers: await headers(),
    });
    return { status: "success", data: { ok: true } };
  } catch (error) {
    console.error("[accept-invite]", error);
    return {
      status: "error",
      error: { code: "INTERNAL", message: "No se pudo completar. Intenta de nuevo." },
    };
  }
}
