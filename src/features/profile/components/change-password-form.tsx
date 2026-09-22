"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { DialogFooter } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { cn } from "@/lib/utils";

import { changePassword } from "../actions/change-password";
import { changePasswordFormSchema, type ChangePasswordFormValues } from "../schemas/profile-schema";

const EMPTY: ChangePasswordFormValues = { currentPassword: "", newPassword: "", confirm: "" };

type Props = {
  /**
   * `page` (default): the profile card. `dialog`: the forced first-sign-in modal — the
   * "current" password is the generic one the admin shared, and actions sit in a DialogFooter.
   */
  variant?: "page" | "dialog";
  /** Dialog variant only: extra action rendered at the start of the footer (e.g. sign out). */
  secondaryAction?: ReactNode;
};

export function ChangePasswordForm({ variant = "page", secondaryAction }: Props) {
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
      router.refresh();
    });
  }

  const isDialog = variant === "dialog";

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className={cn("flex flex-col gap-6", !isDialog && "max-w-xl")}
      noValidate
    >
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
                autoFocus={isDialog}
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {isDialog ? (
                <FieldDescription>La contraseña genérica que te compartieron.</FieldDescription>
              ) : null}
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
      {isDialog ? (
        <DialogFooter>
          {secondaryAction ? <div className="sm:mr-auto">{secondaryAction}</div> : null}
          <SubmitButton pending={pending}>Cambiar contraseña</SubmitButton>
        </DialogFooter>
      ) : (
        <div>
          <SubmitButton pending={pending}>Cambiar contraseña</SubmitButton>
        </div>
      )}
    </form>
  );
}
