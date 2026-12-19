"use client";

import { Lock, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { SubmitButton } from "@/components/shared/submit-button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { CompleteFollowUpButton } from "@/features/follow-ups/components/complete-follow-up-button";
import { InteractionTypesProvider } from "@/features/follow-ups/components/interaction-types-context";
import { formatDateTime, formatRelative } from "@/lib/utils/format";

import { requestProspectException } from "../actions/request-prospect-exception";
import type { CreationBlock } from "../queries/get-creation-block";
import { MIN_EXCEPTION_REASON_LENGTH } from "../schemas/exception-schema";

function overdueLabel(n: number): string {
  return n === 1 ? "1 seguimiento vencido" : `${n} seguimientos vencidos`;
}

type Props = {
  /** Set while the seller can't register prospects: the button explains why instead of navigating. */
  blocked: CreationBlock | null;
  /** Show the explanation right away (the seller landed here from `/prospects/new`). */
  defaultOpen?: boolean;
};

/**
 * Entry point to register a prospect. A seller with overdue follow-ups sees the lock before
 * clicking and completes them in the same window: only new prospects are blocked.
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
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        title={`Bloqueado: tienes ${overdueLabel(blocked.overdue)}`}
      >
        <Lock aria-label="Bloqueado" />
        Nuevo prospecto
      </Button>
      <BlockedDialog blocked={blocked} open={open} onOpenChange={setOpen} />
    </>
  );
}

/** Tells the seller about the block before they need it, with the way out (list and dashboard). */
export function CreationBlockedBanner({ blocked }: { blocked: CreationBlock }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div
        role="status"
        className="bg-card border-destructive/40 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3"
      >
        <p className="flex min-w-0 flex-[1_1_16rem] items-center gap-3">
          <Lock className="text-destructive size-5 shrink-0" aria-hidden />
          <span>
            <span className="font-medium">Tienes {overdueLabel(blocked.overdue)}.</span>{" "}
            {blocked.overdue === 1 ? "Complétalo" : "Complétalos"} para registrar nuevos prospectos.
          </span>
        </p>
        <Button onClick={() => setOpen(true)} className="max-sm:w-full">
          Completar ahora
        </Button>
      </div>
      <BlockedDialog blocked={blocked} open={open} onOpenChange={setOpen} />
    </>
  );
}

function BlockedDialog({
  blocked,
  open,
  onOpenChange,
}: {
  blocked: CreationBlock;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Tienes {overdueLabel(blocked.overdue)}</DialogTitle>
          <DialogDescription>
            {blocked.overdue === 1 ? "Complétalo" : "Complétalos"} para registrar nuevos prospectos.
            Todo lo demás del CRM sigue disponible.
          </DialogDescription>
        </DialogHeader>
        <InteractionTypesProvider types={blocked.interactionTypes}>
          <ul className="divide-y">
            {blocked.followUps.map((f, i) => (
              <li key={f.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{f.title}</p>
                  <p className="text-muted-foreground truncate text-sm">
                    {f.prospect?.name} ·{" "}
                    <span className="text-destructive" title={formatDateTime(f.dueAt)}>
                      venció {formatRelative(f.dueAt)}
                    </span>
                  </p>
                </div>
                {/* Only the oldest one is the primary button: there is one obvious next step. */}
                <CompleteFollowUpButton item={f} variant={i === 0 ? "default" : "outline"} />
              </li>
            ))}
          </ul>
        </InteractionTypesProvider>
        {blocked.pendingRequestAt ? (
          <Alert>
            <AlertTitle>Solicitud enviada</AlertTitle>
            <AlertDescription>
              Enviada el {formatDateTime(blocked.pendingRequestAt)}. Cuando tu gerente, un
              supervisor o un administrador la apruebe podrás registrar un prospecto (recibirás una
              notificación).
            </AlertDescription>
          </Alert>
        ) : (
          <RequestAuthorization />
        )}
      </DialogContent>
    </Dialog>
  );
}

/** The other way out, kept secondary: ask the manager for one prospect today. */
function RequestAuthorization() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  function request() {
    // The authorizer decides with the reason in front of them: no empty requests (48).
    if (reason.trim().length < MIN_EXCEPTION_REASON_LENGTH) {
      setError(
        `Escribe para qué necesitas el alta (al menos ${MIN_EXCEPTION_REASON_LENGTH} caracteres)`,
      );
      return;
    }
    startTransition(async () => {
      const result = await requestProspectException({ reason });
      if (result.status === "error") {
        const fieldError = result.error.fieldErrors?.reason?.[0];
        if (fieldError) setError(fieldError);
        else toast.error(result.error.message);
        return;
      }
      toast.success("Solicitud enviada a tu gerente, supervisores y administradores");
      router.refresh();
    });
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className="text-muted-foreground hover:text-foreground min-h-11 text-left underline underline-offset-4">
        ¿Llegó un cliente ahora? Pedir autorización al gerente
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-3 pt-2">
        <Field data-invalid={!!error}>
          <FieldLabel htmlFor="exception-reason">Motivo</FieldLabel>
          <Textarea
            id="exception-reason"
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError(null);
            }}
            placeholder="Ej. llegó un cliente a piso y no hay otro vendedor disponible"
            aria-invalid={!!error}
          />
          <FieldDescription>
            Tu gerente, un supervisor o un administrador pueden autorizarte un alta para hoy.
          </FieldDescription>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>
        <SubmitButton
          type="button"
          variant="outline"
          pending={pending}
          onClick={request}
          className="self-end"
        >
          Solicitar autorización
        </SubmitButton>
      </CollapsibleContent>
    </Collapsible>
  );
}
