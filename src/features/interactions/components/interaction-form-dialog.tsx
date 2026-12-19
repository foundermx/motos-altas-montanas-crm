"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  dateTimeLocalToIso,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
} from "@/components/shared/datetime-local";
import { DateInput } from "@/components/shared/date-input";
import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import {
  LOST_REASON_TOO_SHORT,
  MIN_LOST_REASON_LENGTH,
} from "@/features/prospects/services/cancel-rules";

import { createInteraction } from "../actions/create-interaction";
import {
  interactionFormSchema,
  interactionRangeMessage,
  type InteractionFormValues,
} from "../schemas/interaction-schema";

export type InteractionOption = {
  id: string;
  label: string;
  color?: string | null;
  /**
   * Outcomes: stage it leads to when further along than the prospect's ("Mover a …"), or the
   * cancellation stage (`cancels`: the move asks for the reason).
   */
  offer?: { id: string; name: string; cancels?: boolean } | null;
};

type Props = {
  prospectId: string;
  /** ISO: start of the prospect's alta day; earlier dates are refused (server too). */
  earliestAt: string;
  timeZone: string;
  types: InteractionOption[];
  outcomes: InteractionOption[];
};

const NONE = "__none__";

/** "Registrar interacción" button + dialog. The form mounts only while open (no reset effects). */
export function InteractionFormDialog({
  prospectId,
  earliestAt,
  timeZone,
  types,
  outcomes,
}: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus data-icon="inline-start" />
        Registrar interacción
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Registrar interacción</DialogTitle>
            <DialogDescription>
              Registra una llamada, mensaje o visita con el prospecto.
            </DialogDescription>
          </DialogHeader>
          {open ? (
            <InteractionForm
              prospectId={prospectId}
              earliestAt={earliestAt}
              timeZone={timeZone}
              types={types}
              outcomes={outcomes}
              onDone={() => setOpen(false)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function InteractionForm({
  prospectId,
  earliestAt,
  timeZone,
  types,
  outcomes,
  onDone,
}: Props & { onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  /** "Mover a <etapa>" starts checked whenever the chosen outcome offers a stage. */
  const [moveStage, setMoveStage] = useState(true);
  const [lostReason, setLostReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  const form = useForm<InteractionFormValues>({
    resolver: zodResolver(interactionFormSchema),
    defaultValues: {
      typeId: types.length === 1 ? (types[0]?.id ?? "") : "",
      outcomeId: "",
      occurredAt: toDateTimeLocalValue(new Date()),
      notes: "",
    },
  });

  const outcomeId = useWatch({ control: form.control, name: "outcomeId" });
  const offer = outcomes.find((o) => o.id === outcomeId)?.offer ?? null;

  function onSubmit(values: InteractionFormValues) {
    setServerError(null);
    const earliest = new Date(earliestAt);
    const occurred = parseDateTimeLocalValue(values.occurredAt);
    if (occurred && occurred < earliest) {
      form.setError("occurredAt", { message: interactionRangeMessage(earliest, timeZone) });
      return;
    }
    const moveTo = offer && moveStage ? offer : null;
    if (moveTo?.cancels && lostReason.trim().length < MIN_LOST_REASON_LENGTH) {
      setReasonError(LOST_REASON_TOO_SHORT);
      return;
    }
    startTransition(async () => {
      const result = await createInteraction({
        prospectId,
        typeId: values.typeId,
        outcomeId: values.outcomeId ?? "",
        occurredAt: dateTimeLocalToIso(values.occurredAt),
        notes: values.notes ?? "",
        stageId: moveTo?.id ?? "",
        lostReason: moveTo?.cancels ? lostReason.trim() : "",
      });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        const reason = result.error.fieldErrors?.lostReason?.[0];
        if (reason) {
          setReasonError(reason);
          return;
        }
        const known = ["typeId", "outcomeId", "occurredAt", "notes"];
        const keys = Object.keys(result.error.fieldErrors ?? {});
        if (!keys.some((k) => known.includes(k))) setServerError(result.error);
        return;
      }
      toast.success(
        moveTo ? `Interacción registrada · Etapa: ${moveTo.name}` : "Interacción registrada",
      );
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="typeId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="interaction-type" data-required>
                  Tipo
                </FieldLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="interaction-type"
                    className="w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Selecciona…" />
                  </SelectTrigger>
                  <SelectContent>
                    {types.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="outcomeId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="interaction-outcome">Resultado</FieldLabel>
                <Select
                  value={field.value ? field.value : NONE}
                  onValueChange={(v) => {
                    field.onChange(v === NONE ? "" : v);
                    setMoveStage(true);
                  }}
                >
                  <SelectTrigger id="interaction-outcome" className="w-full">
                    <SelectValue placeholder="Sin resultado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin resultado</SelectItem>
                    {outcomes.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        <span
                          className="size-2 rounded-full"
                          style={{ backgroundColor: o.color ?? "#94a3b8" }}
                          aria-hidden
                        />
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </div>
        {offer ? (
          <Field orientation="horizontal">
            <Checkbox
              id="interaction-move-stage"
              checked={moveStage}
              onCheckedChange={(v) => setMoveStage(v === true)}
            />
            <FieldLabel htmlFor="interaction-move-stage">Mover a {offer.name}</FieldLabel>
          </Field>
        ) : null}
        {offer?.cancels && moveStage ? (
          <Field data-invalid={reasonError !== null}>
            <FieldLabel htmlFor="interaction-lost-reason" data-required>
              Motivo de la cancelación
            </FieldLabel>
            <Textarea
              id="interaction-lost-reason"
              rows={3}
              maxLength={1000}
              value={lostReason}
              onChange={(e) => {
                setLostReason(e.target.value);
                setReasonError(null);
              }}
              placeholder="Ej. ya compró en otra agencia; no le interesa por el precio…"
              aria-invalid={reasonError !== null}
            />
            <FieldDescription>
              El prospecto pasa a {offer.name}. Mínimo {MIN_LOST_REASON_LENGTH} caracteres; lo
              revisan gerentes y supervisores.
            </FieldDescription>
            {reasonError ? <FieldError>{reasonError}</FieldError> : null}
          </Field>
        ) : null}
        <Controller
          control={form.control}
          name="occurredAt"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="interaction-occurred-at" data-required>
                Fecha y hora
              </FieldLabel>
              <DateInput
                id="interaction-occurred-at"
                type="datetime-local"
                step={60}
                min={toDateTimeLocalValue(new Date(earliestAt))}
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="notes"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="interaction-notes">Notas</FieldLabel>
              <Textarea
                id="interaction-notes"
                rows={3}
                placeholder="¿Qué se habló? ¿Qué sigue?"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <FormError error={serverError} />
      </FieldGroup>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            Cancelar
          </Button>
        </DialogClose>
        <SubmitButton pending={pending}>Registrar</SubmitButton>
      </DialogFooter>
    </form>
  );
}
