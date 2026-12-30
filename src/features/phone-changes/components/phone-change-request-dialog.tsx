"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionError } from "@/lib/actions/action-result";
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { requestPhoneChange } from "../actions/request-phone-change";
import {
  requestPhoneChangeFormSchema,
  type RequestPhoneChangeFormValues,
} from "../schemas/phone-change-schema";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPhone: string;
  /** Same key as the `useDraftOpen` that opens it: what was typed survives a refresh. */
  draftKey: string;
};

/** A seller asks to replace the WhatsApp number they already captured. */
export function PhoneChangeRequestDialog({ open, onOpenChange, currentPhone, draftKey }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Solicitar cambio de WhatsApp</DialogTitle>
          <DialogDescription>
            Tu número actual es {currentPhone}. El cambio lo aprueba el gerente de tu sucursal, un
            supervisor o un administrador; te avisaremos cuando lo resuelvan.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <PhoneChangeRequestForm draftKey={draftKey} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function PhoneChangeRequestForm({ draftKey, onDone }: { draftKey: string; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const form = useForm<RequestPhoneChangeFormValues>({
    resolver: zodResolver(requestPhoneChangeFormSchema),
    defaultValues: { requestedPhone: "", reason: "" },
  });
  const clearDraft = useFormDraft(form, draftKey);

  function onSubmit(values: RequestPhoneChangeFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await requestPhoneChange(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      clearDraft();
      toast.success("Solicitud enviada");
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="requestedPhone"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="phone-change-new" data-required>
                Número nuevo
              </FieldLabel>
              <Input
                id="phone-change-new"
                inputMode="tel"
                autoComplete="tel"
                placeholder="271 123 4567"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="reason"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="phone-change-reason">Motivo (opcional)</FieldLabel>
              <Textarea
                id="phone-change-reason"
                rows={3}
                placeholder="Ej. Cambié de número"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>Ayuda a quien aprueba a entender el cambio.</FieldDescription>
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
        <SubmitButton pending={pending} dirty={form.formState.isDirty}>
          Enviar solicitud
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
