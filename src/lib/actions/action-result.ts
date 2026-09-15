import type { AppErrorCode, FieldErrors } from "@/lib/errors/app-error";

export type ActionError = {
  code: AppErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
};

/**
 * Uniform return type for every Server Action. Expected failures are *returned*, never
 * thrown, so client components can render them with `useActionState`/`useTransition`.
 */
export type ActionResult<T = void> =
  { status: "success"; data: T } | { status: "error"; error: ActionError };

export function ok<T>(data: T): ActionResult<T> {
  return { status: "success", data };
}

export function fail<T = never>(error: ActionError): ActionResult<T> {
  return { status: "error", error };
}
