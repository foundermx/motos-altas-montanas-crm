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

import { LOST_REASON_TOO_SHORT, MIN_LOST_REASON_LENGTH } from "../services/cancel-rules";

/** What the reason is for: cancelling the lead, or sending a contacted lead back to Nuevo. */
type Kind = "cancel" | "back_to_new";

type Props = {
  kind?: Kind;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Same key as the `useDraftDialog` that opens it: the reason survives a refresh. */
  draftKey: string;
  prospectName: string;
  stageName: string;
  pending: boolean;
  onConfirm: (reason: string) => void;
};

/** Asks the seller for the mandatory reason before moving a lead to a "cancelled" stage. */
export function CancelProspectDialog({
  kind = "cancel",
  open,
  onOpenChange,
  draftKey,
  prospectName,
  stageName,
  pending,
  onConfirm,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {open ? (
          <CancelForm
            kind={kind}
            draftKey={draftKey}
            prospectName={prospectName}
            stageName={stageName}
            pending={pending}
            onConfirm={onConfirm}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CancelForm({
  kind = "cancel",
  draftKey,
  prospectName,
  stageName,
  pending,
  onConfirm,
  onCancel,
}: Omit<Props, "open" | "onOpenChange"> & { onCancel: () => void }) {
  const [reason, setReason] = useDraftField(draftKey, "reason", "");
  const [touched, setTouched] = useState(false);
  const tooShort = reason.trim().length < MIN_LOST_REASON_LENGTH;
  const back = kind === "back_to_new";

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!tooShort) onConfirm(reason.trim());
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <DialogHeader>
        <DialogTitle>{back ? `Regresar a ${stageName}` : "Cancelar prospecto"}</DialogTitle>
        <DialogDescription>
          {back
            ? `${prospectName} ya tuvo contacto y «${stageName}» significa sin contactar. Escribe por qué regresa; queda en el historial.`
            : `${prospectName} pasará a «${stageName}». El motivo es obligatorio y lo revisan gerentes y supervisores.`}
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={touched && tooShort}>
        <FieldLabel htmlFor="lost-reason">
          {back ? "Motivo del regreso" : "Motivo de la cancelación"}
        </FieldLabel>
        <Textarea
          id="lost-reason"
          rows={4}
          maxLength={1000}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={
            back
              ? "Ej. la interacción se registró en el prospecto equivocado…"
              : "Ej. no contestó en 5 intentos; el número es incorrecto; compró en otra agencia…"
          }
          aria-invalid={touched && tooShort}
          autoFocus
        />
        <FieldDescription>Mínimo {MIN_LOST_REASON_LENGTH} caracteres.</FieldDescription>
        {touched && tooShort ? <FieldError>{LOST_REASON_TOO_SHORT}</FieldError> : null}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Volver
        </Button>
        <SubmitButton pending={pending} variant={back ? "default" : "destructive"}>
          {back ? `Regresar a ${stageName}` : "Cancelar prospecto"}
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
