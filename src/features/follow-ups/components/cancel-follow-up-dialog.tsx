"use client";

import { useDraftField } from "@/hooks/use-draft";

import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";

/** Why the button is still disabled: the note needs a few characters. */
export function MinLengthHint({ length, min }: { length: number; min: number }) {
  return (
    <FieldDescription aria-live="polite">
      {length >= min ? "Listo." : `Escribe al menos ${min} caracteres (llevas ${length}).`}
    </FieldDescription>
  );
}

/** Cancelling a follow-up needs a reason. Mount it only while open. */
export function CancelFollowUpDialog({
  onOpenChange,
  draftKey,
  pending,
  onConfirm,
}: {
  onOpenChange: (o: boolean) => void;
  /** Same key as the `useDraftOpen` that opens it: the reason survives a refresh. */
  draftKey: string;
  pending: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useDraftField(draftKey, "reason", "");
  const length = reason.trim().length;
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cancelar seguimiento</DialogTitle>
          <DialogDescription>
            No se borra: queda cancelado con tu motivo, visible en la bitácora.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="cancel-reason" data-required>
            Motivo
          </FieldLabel>
          <Textarea
            id="cancel-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <MinLengthHint length={length} min={MIN_OVERDUE_NOTE_LENGTH} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Volver
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={length < MIN_OVERDUE_NOTE_LENGTH}
            onClick={() => onConfirm(reason)}
          >
            Cancelar seguimiento
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
