"use client";

import { CalendarClock, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { SubmitButton } from "@/components/shared/submit-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { formatDateTime } from "@/lib/utils/format";

import { requestProspectException } from "../actions/request-prospect-exception";

type Blocked = {
  overdue: number;
  /** ISO date of a request already waiting for approval. */
  pendingRequestAt: string | null;
};

type Props = {
  /** Set while the seller can't register prospects: the button explains why instead of navigating. */
  blocked: Blocked | null;
  /** Show the explanation right away (the seller landed here from `/prospects/new`). */
  defaultOpen?: boolean;
};

/**
 * Entry point to register a prospect. A seller with overdue follow-ups stays on the page and gets
 * a window with the reason: only new prospects are blocked, the rest of the CRM keeps working.
 */
export function NewProspectButton({ blocked, defaultOpen = false }: Props) {
  const [open, setOpen] = useState(defaultOpen);

  if (!blocked) {
    return (
      <Button asChild>
        <Link href="/prospects/new">
          <Plus />
          Nuevo prospecto
        </Link>
      </Button>
    );
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus />
        Nuevo prospecto
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <CreationBlocked {...blocked} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function CreationBlocked({ overdue, pendingRequestAt }: Blocked) {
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
      toast.success("Solicitud enviada a tu gerente, supervisores y administradores");
      router.refresh();
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {overdue === 1
            ? "Tienes 1 seguimiento vencido"
            : `Tienes ${overdue} seguimientos vencidos`}
        </DialogTitle>
        <DialogDescription>
          Por eso no puedes registrar prospectos nuevos hasta completarlos; tu gerente también
          recibe el aviso de tus pendientes. Todo lo demás del CRM sigue disponible.
        </DialogDescription>
      </DialogHeader>

      {pendingRequestAt ? (
        <Alert>
          <AlertTitle>Solicitud enviada</AlertTitle>
          <AlertDescription>
            Enviada el {formatDateTime(pendingRequestAt)}. Cuando tu gerente, un supervisor o un
            administrador la apruebe podrás registrar un prospecto (recibirás una notificación).
          </AlertDescription>
        </Alert>
      ) : (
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
            Si necesitas registrar a un cliente ahora, tu gerente, un supervisor o un administrador
            pueden autorizarte un alta para hoy.
          </FieldDescription>
        </Field>
      )}

      <DialogFooter>
        <Button asChild variant="outline">
          <Link href="/follow-ups">
            <CalendarClock />
            Ir a mis seguimientos
          </Link>
        </Button>
        {pendingRequestAt ? null : (
          <SubmitButton type="button" pending={pending} onClick={request}>
            Solicitar autorización
          </SubmitButton>
        )}
      </DialogFooter>
    </>
  );
}
