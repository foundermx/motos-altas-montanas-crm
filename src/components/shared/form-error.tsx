import type { ActionError } from "@/lib/actions/action-result";

/** Renders the top-level message of a failed ActionResult (field errors are shown inline). */
export function FormError({ error }: { error: ActionError | null | undefined }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-destructive text-sm">
      {error.message}
    </p>
  );
}
