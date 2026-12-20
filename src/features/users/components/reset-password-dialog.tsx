"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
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
import { Input } from "@/components/ui/input";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { resetUserPassword } from "../actions/reset-user-password";
import { resetPasswordFormSchema, type ResetPasswordFormValues } from "../schemas/user-schema";

export type ResetPasswordTarget = { id: string; name: string; email: string; isSelf: boolean };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: ResetPasswordTarget | null;
};

export function ResetPasswordDialog({ open, onOpenChange, target }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Restablecer contraseña</DialogTitle>
          <DialogDescription>{target ? `${target.name} · ${target.email}` : ""}</DialogDescription>
        </DialogHeader>
        {open && target ? (
          <ResetPasswordForm target={target} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordForm({
  target,
  onDone,
}: {
  target: ResetPasswordTarget;
  onDone: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: { password: "", confirm: "" },
  });

  function onSubmit(values: ResetPasswordFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await resetUserPassword({ id: target.id, password: values.password });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Contraseña restablecida");
      onDone();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="password"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="reset-password">Nueva contraseña</FieldLabel>
              <Input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                autoFocus
                {...field}
                aria-invalid={fieldState.invalid}
              />
              <FieldDescription>
                Mínimo 8 caracteres.{" "}
                {target.isSelf
                  ? "Tu sesión actual se mantiene."
                  : "Se cerrarán todas sus sesiones y al entrar tendrá que elegir una propia."}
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
              <FieldLabel htmlFor="reset-confirm">Confirmar contraseña</FieldLabel>
              <Input
                id="reset-confirm"
                type="password"
                autoComplete="new-password"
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
        <SubmitButton pending={pending} dirty={form.formState.isDirty}>
          Restablecer
        </SubmitButton>
      </DialogFooter>
    </form>
  );
}
