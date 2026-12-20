"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { changePassword } from "../actions/change-password";
import { changePasswordFormSchema, type ChangePasswordFormValues } from "../schemas/profile-schema";

const EMPTY: ChangePasswordFormValues = { currentPassword: "", newPassword: "", confirm: "" };

/** `doneHref`: where to go after a forced change (temporary password); otherwise stay and refresh. */
export function ChangePasswordForm({ doneHref }: { doneHref?: string } = {}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const form = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
    defaultValues: EMPTY,
  });

  function onSubmit(values: ChangePasswordFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Contraseña actualizada");
      form.reset(EMPTY);
      if (doneHref) router.replace(doneHref);
      else router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="currentPassword"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="password-current">Contraseña actual</FieldLabel>
              <Input
                id="password-current"
                type="password"
                autoComplete="current-password"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="newPassword"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="password-new">Nueva contraseña</FieldLabel>
              <Input
                id="password-new"
                type="password"
                autoComplete="new-password"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>
                Mínimo 8 caracteres. Se cerrarán tus sesiones en otros dispositivos.
              </FieldDescription>
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="confirm"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="password-confirm">Confirmar nueva contraseña</FieldLabel>
              <Input
                id="password-confirm"
                type="password"
                autoComplete="new-password"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
      </FieldGroup>
      <FormError error={serverError} />
      <div>
        <SubmitButton pending={pending} dirty={form.formState.isDirty}>
          Cambiar contraseña
        </SubmitButton>
      </div>
    </form>
  );
}
