import "server-only";

import { DrizzleQueryError } from "drizzle-orm";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";

import { WHATSAPP_PHONE_UNIQUE } from "@/db/schema/memberships";
import { AppError, isAppError } from "@/lib/errors/app-error";
import { assertCan } from "@/lib/permissions/can";
import type { Permission } from "@/lib/permissions/permissions";
import { requireTenantContext } from "@/lib/tenant/get-tenant-context";
import type { TenantContext } from "@/lib/tenant/types";

import { fail, ok, type ActionResult } from "./action-result";

type PgError = { code?: string; constraint_name?: string; constraint?: string };

export type ActionHandlerArgs<TInput> = { input: TInput; ctx: TenantContext };

export type ActionConfig<TSchema extends z.ZodType, TOutput> = {
  /** Zod schema for the raw client input. Validation always runs server-side. */
  schema: TSchema;
  /** Coarse permission gate, checked before the handler. Fine-grained scope lives in the handler. */
  permission?: Permission;
  /** Only for the password change itself: runs even while the password is still temporary. */
  allowTemporaryPassword?: boolean;
  handler: (args: ActionHandlerArgs<z.output<TSchema>>) => Promise<TOutput>;
};

/**
 * Standard pipeline for every Server Action:
 *   session → tenant context → permission → Zod validation → handler → ActionResult
 *
 * Usage inside a `"use server"` file:
 *   export async function createBranch(input: unknown) {
 *     return runAction({ schema: createBranchSchema, permission: "branches:create", handler }, input);
 *   }
 */
export async function runAction<TSchema extends z.ZodType, TOutput>(
  config: ActionConfig<TSchema, TOutput>,
  rawInput: unknown,
): Promise<ActionResult<TOutput>> {
  try {
    const ctx = await requireTenantContext();
    if (ctx.user.mustChangePassword && !config.allowTemporaryPassword) {
      throw AppError.forbidden("Cambia tu contraseña temporal para continuar");
    }
    if (config.permission) assertCan(ctx, config.permission);

    const parsed = config.schema.safeParse(rawInput);
    if (!parsed.success) return validationFailure(parsed.error);

    const data = await config.handler({ input: parsed.data as z.output<TSchema>, ctx });
    return ok(data);
  } catch (error) {
    return handleActionError(error);
  }
}

/**
 * Same pipeline for the few actions that run WITHOUT a session (password reset from the login
 * screen): Zod validation → handler → ActionResult. No tenant context exists, so the handler
 * must never trust the input to pick a tenant or user beyond what it verifies itself.
 */
export async function runPublicAction<TSchema extends z.ZodType, TOutput>(
  config: { schema: TSchema; handler: (input: z.output<TSchema>) => Promise<TOutput> },
  rawInput: unknown,
): Promise<ActionResult<TOutput>> {
  try {
    const parsed = config.schema.safeParse(rawInput);
    if (!parsed.success) return validationFailure(parsed.error);
    return ok(await config.handler(parsed.data as z.output<TSchema>));
  } catch (error) {
    return handleActionError(error);
  }
}

function validationFailure<T>(error: z.ZodError): ActionResult<T> {
  const flat = z.flattenError(error) as {
    formErrors: string[];
    fieldErrors: Record<string, string[] | undefined>;
  };
  const fieldErrors: Record<string, string[]> = {};
  for (const [key, msgs] of Object.entries(flat.fieldErrors)) {
    if (msgs && msgs.length) fieldErrors[key] = msgs;
  }
  return fail({
    code: "VALIDATION",
    message: flat.formErrors[0] ?? "Revisa los campos marcados",
    fieldErrors,
  });
}

/** Maps any thrown error to an ActionResult without leaking internals. */
export function handleActionError<T = never>(error: unknown): ActionResult<T> {
  // Let Next.js control-flow errors (redirect/notFound) propagate.
  unstable_rethrow(error);

  if (isAppError(error)) {
    return fail({ code: error.code, message: error.message, fieldErrors: error.fieldErrors });
  }

  // Drizzle wraps driver errors: the Postgres error (code, constraint name) is the cause.
  const pg = (error instanceof DrizzleQueryError ? error.cause : error) as PgError;
  if (pg && typeof pg === "object" && typeof pg.code === "string") {
    if (pg.code === "23505") {
      if (pg.constraint_name === WHATSAPP_PHONE_UNIQUE) {
        const message = "Ese número de WhatsApp ya lo tiene otro usuario";
        return fail({ code: "CONFLICT", message, fieldErrors: { whatsappPhone: [message] } });
      }
      return fail({ code: "CONFLICT", message: "Ya existe un registro con esos datos" });
    }
    if (pg.code === "23503") {
      return fail({
        code: "BUSINESS_RULE",
        message: "La operación hace referencia a un registro inválido o en uso",
      });
    }
  }

  const errorId = crypto.randomUUID();
  console.error(`[action-error ${errorId}]`, error);
  const internal = AppError.internal();
  return fail({
    code: internal.code,
    message: `${internal.message} (ref: ${errorId.slice(0, 8)})`,
  });
}
