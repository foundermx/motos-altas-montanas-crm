"use client";

import { CalendarClock, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { SubmitButton } from "@/components/shared/submit-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { formatDateTime } from "@/lib/utils/format";

import { requestProspectException } from "../actions/request-prospect-exception";

type Props = {
  overdue: number;
  /** ISO date of a request already waiting for approval. */
  pendingRequestAt: string | null;
};

/** Shown instead of the form while a seller has overdue follow-ups and no approved exception. */
export function CreationBlocked({ overdue, pendingRequestAt }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");

  function request() {
    startTransition(async () => {
      const result = await requestProspectException({ reason });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      toast.success("Solicitud enviada a supervisores y administradores");
      router.refresh();
    });
  }

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <Alert variant="destructive">
        <ShieldAlert />
        <AlertTitle>
          {overdue === 1
            ? "Tienes 1 seguimiento vencido"
            : `Tienes ${overdue} seguimientos vencidos`}
        </AlertTitle>
        <AlertDescription>
          No puedes registrar prospectos nuevos hasta completarlos; tu gerente también recibe el
          aviso de tus pendientes. Si necesitas registrar a un cliente ahora, solicita autorización.
        </AlertDescription>
      </Alert>

      <div>
        <Button asChild variant="outline">
          <Link href="/follow-ups">
            <CalendarClock />
            Ir a mis seguimientos
          </Link>
        </Button>
      </div>

      {pendingRequestAt ? (
        <Alert>
          <AlertTitle>Solicitud enviada</AlertTitle>
          <AlertDescription>
            Enviada el {formatDateTime(pendingRequestAt)}. Cuando un supervisor o administrador la
            apruebe podrás registrar un prospecto (recibirás una notificación).
          </AlertDescription>
        </Alert>
      ) : (
        <div className="bg-card ring-foreground/5 flex flex-col gap-3 rounded-2xl p-6 shadow-(--card-shadow) ring-1">
          <Field>
            <FieldLabel htmlFor="exception-reason">Motivo (opcional)</FieldLabel>
            <Textarea
              id="exception-reason"
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Ej. llegó un cliente a piso y no hay otro vendedor disponible"
            />
            <FieldDescription>
              Supervisores y administradores pueden autorizarte un alta para hoy.
            </FieldDescription>
          </Field>
          <div>
            <SubmitButton type="button" pending={pending} onClick={request}>
              Solicitar autorización
            </SubmitButton>
          </div>
        </div>
      )}
    </div>
  );
}
