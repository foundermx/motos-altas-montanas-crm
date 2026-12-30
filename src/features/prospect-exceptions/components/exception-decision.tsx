"use client";

import { Check, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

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
import { useDraftField, useDraftOpen } from "@/hooks/use-draft";

import { decideProspectException } from "../actions/decide-prospect-exception";
import { undoProspectExceptionApproval } from "../actions/undo-prospect-exception-approval";
import { MIN_EXCEPTION_REASON_LENGTH } from "../schemas/exception-schema";

const UNDO_MS = 5000;

/** Aprobar (one click, with "Deshacer") and Rechazar (asks why) for one pending request. */
export function ExceptionDecision({ id, sellerName }: { id: string; sellerName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // The rejection reopens after a refresh with its reason (hooks/use-draft.tsx).
  const draftKey = `exception:${id}:reject`;
  const [rejecting, setRejecting] = useDraftOpen(draftKey);

  function undo() {
    startTransition(async () => {
      const result = await undoProspectExceptionApproval({ id });
      if (result.status === "error") toast.error(result.error.message);
      else toast.success("Aprobación deshecha: la solicitud sigue pendiente");
      router.refresh();
    });
  }

  function decide(reason?: string) {
    startTransition(async () => {
      const result = await decideProspectException(
        reason === undefined ? { id, decision: "approve" } : { id, decision: "reject", reason },
      );
      if (result.status === "error") {
        toast.error(result.error.fieldErrors?.reason?.[0] ?? result.error.message);
        if (result.error.code === "VALIDATION") return;
      } else if (reason === undefined) {
        toast.success(`Aprobada: ${sellerName} puede registrar 1 prospecto hoy`, {
          duration: UNDO_MS,
          action: { label: "Deshacer", onClick: undo },
        });
      } else toast.success("Solicitud rechazada");
      setRejecting(false);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => decide()} disabled={pending} aria-label={`Aprobar a ${sellerName}`}>
        <Check />
        Aprobar
      </Button>
      <Button
        variant="outline"
        onClick={() => setRejecting(true)}
        disabled={pending}
        aria-label={`Rechazar a ${sellerName}`}
      >
        <X />
        Rechazar
      </Button>
      <Dialog open={rejecting} onOpenChange={setRejecting}>
        <DialogContent>
          {rejecting ? (
            <RejectForm
              draftKey={draftKey}
              sellerName={sellerName}
              pending={pending}
              onConfirm={decide}
              onCancel={() => setRejecting(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The rejection reason is required: the seller reads it in their notice, and it stays in Actividad. */
function RejectForm({
  draftKey,
  sellerName,
  pending,
  onConfirm,
  onCancel,
}: {
  draftKey: string;
  sellerName: string;
  pending: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useDraftField(draftKey, "reason", "");
  const [touched, setTouched] = useState(false);
  const tooShort = reason.trim().length < MIN_EXCEPTION_REASON_LENGTH;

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
        <DialogTitle>Rechazar la solicitud de {sellerName}</DialogTitle>
        <DialogDescription>
          {sellerName} recibirá el aviso con este motivo; también queda en Actividad.
        </DialogDescription>
      </DialogHeader>
      <Field data-invalid={touched && tooShort}>
        <FieldLabel htmlFor="reject-reason">Motivo del rechazo</FieldLabel>
        <Textarea
          id="reject-reason"
          rows={3}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ej. primero completa los seguimientos vencidos de ayer"
          aria-invalid={touched && tooShort}
          autoFocus
        />
        <FieldDescription>Mínimo {MIN_EXCEPTION_REASON_LENGTH} caracteres.</FieldDescription>
        {touched && tooShort ? (
          <FieldError>
            Escribe por qué la rechazas (al menos {MIN_EXCEPTION_REASON_LENGTH} caracteres)
          </FieldError>
        ) : null}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
          Volver
        </Button>
        <SubmitButton pending={pending} variant="destructive">
          Rechazar
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
