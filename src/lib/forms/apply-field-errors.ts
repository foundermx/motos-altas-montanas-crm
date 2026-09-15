import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import type { ActionError } from "@/lib/actions/action-result";

/**
 * Copies server-side field errors from an ActionResult onto a react-hook-form instance so the
 * same `FieldError` UI shows both client and server validation.
 */
export function applyFieldErrors<T extends FieldValues>(
  setError: UseFormSetError<T>,
  error: ActionError,
): void {
  if (!error.fieldErrors) return;
  for (const [field, messages] of Object.entries(error.fieldErrors)) {
    const message = messages?.[0];
    if (message) setError(field as Path<T>, { type: "server", message });
  }
}
