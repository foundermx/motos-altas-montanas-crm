"use client";

import { useState } from "react";

import { OptionSelect } from "@/components/shared/option-select";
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

import { MIN_COMPLETION_NOTE_LENGTH, MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";
import { useInteractionTypes } from "./interaction-types-context";

/** Why the button is still disabled: the note needs a few characters. */
export function MinLengthHint({ length, min }: { length: number; min: number }) {
  return (
    <FieldDescription aria-live="polite">
      {length >= min ? "Listo." : `Escribe al menos ${min} caracteres (llevas ${length}).`}
    </FieldDescription>
  );
}

/** Note to complete a follow-up, or reason to cancel it (`cancel`). Mount it only while open. */
export function FollowUpNoteDialog({
  onOpenChange,
  pending,
  overdue = false,
  cancel = false,
  needsType = false,
  onConfirm,
}: {
  onOpenChange: (o: boolean) => void;
  pending: boolean;
  /** Completing logs an interaction: a follow-up without type asks for one (47). */
  needsType?: boolean;
  /** Past due: same rule, the wording asks what happened. */
  overdue?: boolean;
  /** Same dialog to cancel: the reason is mandatory and stays on the follow-up and in the log. */
  cancel?: boolean;
  onConfirm: (notes: string, typeId?: string) => void;
}) {
  const [notes, setNotes] = useState("");
  const types = useInteractionTypes();
  const askType = needsType && !cancel;
  const [typeId, setTypeId] = useState("");
  // Mirrors the server schemas: a note to complete, a reason to cancel.
  const min = cancel ? MIN_OVERDUE_NOTE_LENGTH : MIN_COMPLETION_NOTE_LENGTH;
  const noteOk = notes.trim().length >= min;
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{cancel ? "Cancelar seguimiento" : "Completar seguimiento"}</DialogTitle>
          <DialogDescription>
            {cancel
              ? "No se borra: queda cancelado con tu motivo, visible en la bitácora."
              : overdue
                ? "Este seguimiento ya venció: escribe qué pasó. Queda registrado."
                : "Escribe cómo fue: queda registrado en el seguimiento y como interacción."}
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="complete-notes" data-required>
            {cancel ? "Motivo" : overdue ? "Qué pasó" : "Notas"}
          </FieldLabel>
          <Textarea
            id="complete-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <MinLengthHint length={notes.trim().length} min={min} />
        </Field>
        {askType ? (
          <Field>
            <FieldLabel htmlFor="complete-type" data-required>
              Tipo de interacción
            </FieldLabel>
            <OptionSelect
              id="complete-type"
              value={typeId}
              onChange={setTypeId}
              options={types}
              placeholder="Selecciona el tipo"
            />
          </Field>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            {cancel ? "Volver" : "Cancelar"}
          </Button>
          <SubmitButton
            type="button"
            pending={pending}
            disabled={!noteOk || (askType && !typeId)}
            onClick={() => onConfirm(notes, askType ? typeId : undefined)}
          >
            {cancel ? "Cancelar seguimiento" : "Completar"}
          </SubmitButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
