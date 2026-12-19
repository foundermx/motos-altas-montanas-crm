"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { DateInput } from "@/components/shared/date-input";
import { dateTimeLocalToIso, toDateTimeLocalValue } from "@/components/shared/datetime-local";
import { FormError } from "@/components/shared/form-error";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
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
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createFollowUp } from "../actions/create-follow-up";
import { updateFollowUp } from "../actions/update-follow-up";
import { followUpFormSchema, type FollowUpFormValues } from "../schemas/follow-up-schema";
import { defaultFollowUpDueAt } from "../services/follow-up-limits";

export type FollowUpFormContext = {
  prospectId: string;
  types: SelectOption[];
  assignees: SelectOption[];
  /** Preselected assignee (prospect's seller or the actor). */
  defaultAssigneeId: string;
  /** Sellers cannot pick another assignee. */
  assigneeLocked: boolean;
};

export type FollowUpEditData = {
  id: string;
  title: string;
  typeId: string | null;
  dueAt: Date;
  assignedUserId: string;
  notes: string | null;
};

type Props = {
  context: FollowUpFormContext;
  /** When provided the dialog edits instead of creating. */
  followUp?: FollowUpEditData | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "Programar seguimiento" button that owns its dialog state (lead header). */
export function NewFollowUpButton({ context }: { context: FollowUpFormContext }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        <CalendarPlus data-icon="inline-start" />
        Programar seguimiento
      </Button>
      <FollowUpFormDialog context={context} open={open} onOpenChange={setOpen} />
    </>
  );
}

export function FollowUpFormDialog({ context, followUp, open, onOpenChange }: Props) {
  const isEdit = Boolean(followUp);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar seguimiento" : "Programar seguimiento"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Actualiza la tarea programada."
              : "Define qué hay que hacer, cuándo y quién lo hará."}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <FollowUpForm context={context} followUp={followUp} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function FollowUpForm({
  context,
  followUp,
  onDone,
}: {
  context: FollowUpFormContext;
  followUp?: FollowUpEditData | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  /** Earliest pickable moment: the picker greys out past days (the server rejects them too). */
  const [minDueAt] = useState(() => toDateTimeLocalValue(new Date()));

  const form = useForm<FollowUpFormValues>({
    resolver: zodResolver(followUpFormSchema),
    defaultValues: {
      title: followUp?.title ?? "",
      typeId: followUp?.typeId ?? "",
      dueAt: toDateTimeLocalValue(followUp?.dueAt ?? defaultFollowUpDueAt(new Date())),
      assignedUserId: followUp?.assignedUserId ?? context.defaultAssigneeId,
      notes: followUp?.notes ?? "",
    },
  });

  function onSubmit(values: FollowUpFormValues) {
    setServerError(null);
    startTransition(async () => {
      const payload = {
        title: values.title,
        typeId: values.typeId ?? "",
        dueAt: dateTimeLocalToIso(values.dueAt),
        assignedUserId: values.assignedUserId,
        notes: values.notes ?? "",
      };
      const result = followUp
        ? await updateFollowUp({ id: followUp.id, ...payload })
        : await createFollowUp({ prospectId: context.prospectId, ...payload });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success(followUp ? "Seguimiento actualizado" : "Seguimiento programado");
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="title"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="fu-title" data-required>
                Título
              </FieldLabel>
              <Input
                id="fu-title"
                {...field}
                autoFocus
                placeholder="Llamar para cotización"
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="typeId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="fu-type">Tipo</FieldLabel>
                <OptionSelect
                  id="fu-type"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  options={context.types}
                  emptyLabel="Sin tipo"
                  invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="dueAt"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="fu-due" data-required>
                  Fecha y hora
                </FieldLabel>
                <DateInput
                  id="fu-due"
                  type="datetime-local"
                  min={minDueAt}
                  {...field}
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="assignedUserId"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="fu-assignee" data-required>
                Responsable
              </FieldLabel>
              <OptionSelect
                id="fu-assignee"
                value={field.value}
                onChange={field.onChange}
                options={context.assignees}
                disabled={context.assigneeLocked}
                invalid={fieldState.invalid}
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
              <FieldLabel htmlFor="fu-notes">Notas</FieldLabel>
              <Textarea id="fu-notes" rows={3} {...field} aria-invalid={fieldState.invalid} />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
      </FieldGroup>
      <FormError error={serverError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <SubmitButton pending={pending}>{followUp ? "Guardar" : "Programar"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
