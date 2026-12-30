"use client";

import { useState } from "react";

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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

import { DELETION_NOTE_TOO_SHORT, MIN_DELETION_NOTE_LENGTH } from "../services/prospect-retention";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Same key as the `useDraftOpen` that opens it: the note survives a refresh. */
  draftKey: string;
  prospectName: string;
  pending: boolean;
  onConfirm: (note: string) => void;
};

/** Asks the manager why before soft-deleting a lead; the reason goes to the activity log. */
export function DeleteProspectDialog({
  open,
  onOpenChange,
  draftKey,
  prospectName,
  pending,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <DeleteForm
            draftKey={draftKey}
            prospectName={prospectName}
            pending={pending}
            onConfirm={onConfirm}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DeleteForm({
  draftKey,
  prospectName,
  pending,
  onConfirm,
  onCancel,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const [note, setNote] = useDraftField(draftKey, "note", "");
  const [touched, setTouched] = useState(false);
  const tooShort = note.trim().length < MIN_DELETION_NOTE_LENGTH;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!tooShort) onConfirm(note.trim());
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <DialogHeader>
        <DialogTitle>Eliminar prospecto</DialogTitle>
        <DialogDescription>
          {prospectName} dejará de aparecer en listados, pipeline y métricas y su teléfono quedará
          libre para registrarse de nuevo. Su historial se conserva para auditoría y cuenta en el
          reporte de eliminados.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={touched && tooShort}>
        <FieldLabel htmlFor="deletion-note">Motivo de la eliminación</FieldLabel>
        <Textarea
          id="deletion-note"
          rows={4}
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ej. registro de prueba; el cliente pidió que no lo contactemos…"
          aria-invalid={touched && tooShort}
          autoFocus
        />
        <FieldDescription>
          Mínimo {MIN_DELETION_NOTE_LENGTH} caracteres. Queda en la bitácora.
        </FieldDescription>
        {touched && tooShort ? <FieldError>{DELETION_NOTE_TOO_SHORT}</FieldError> : null}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Volver
        </Button>
        <SubmitButton pending={pending} variant="destructive">
          Eliminar
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
