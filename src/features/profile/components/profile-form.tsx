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

import { updateProfile } from "../actions/update-profile";
import { updateProfileFormSchema, type UpdateProfileFormValues } from "../schemas/profile-schema";

type Props = {
  user: { name: string; email: string };
  roleLabel: string;
  branchName: string | null;
};

export function ProfileForm({ user, roleLabel, branchName }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const form = useForm<UpdateProfileFormValues>({
    resolver: zodResolver(updateProfileFormSchema),
    defaultValues: { name: user.name },
  });

  function onSubmit(values: UpdateProfileFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await updateProfile(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Perfil actualizado");
      form.reset({ name: values.name.trim() });
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex max-w-xl flex-col gap-6"
      noValidate
    >
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="profile-name">Nombre</FieldLabel>
              <Input
                id="profile-name"
                autoComplete="name"
                {...field}
                aria-invalid={fieldState.invalid}
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Field>
          <FieldLabel htmlFor="profile-email">Correo electrónico</FieldLabel>
          <Input id="profile-email" value={user.email} readOnly disabled />
          <FieldDescription>
            Es tu identificador para iniciar sesión; solo un administrador puede cambiarlo.
          </FieldDescription>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="profile-role">Rol</FieldLabel>
            <Input id="profile-role" value={roleLabel} readOnly disabled />
          </Field>
          <Field>
            <FieldLabel htmlFor="profile-branch">Sucursal</FieldLabel>
            <Input id="profile-branch" value={branchName ?? "Todas"} readOnly disabled />
          </Field>
        </div>
      </FieldGroup>
      <FormError error={serverError} />
      <div>
        <SubmitButton pending={pending}>Guardar cambios</SubmitButton>
      </div>
    </form>
  );
}
