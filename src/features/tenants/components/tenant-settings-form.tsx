"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { updateTenantSettings } from "../actions/update-tenant-settings";
import {
  updateTenantSettingsSchema,
  type UpdateTenantSettingsInput,
} from "../schemas/tenant-schema";

const TIMEZONES = [
  "America/Mexico_City",
  "America/Cancun",
  "America/Chihuahua",
  "America/Hermosillo",
  "America/Tijuana",
  "America/Monterrey",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Argentina/Buenos_Aires",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/Madrid",
  "UTC",
];

const CURRENCIES: SelectOption[] = [
  { value: "MXN", label: "MXN — Peso mexicano" },
  { value: "USD", label: "USD — Dólar estadounidense" },
  { value: "COP", label: "COP — Peso colombiano" },
  { value: "PEN", label: "PEN — Sol peruano" },
  { value: "CLP", label: "CLP — Peso chileno" },
  { value: "ARS", label: "ARS — Peso argentino" },
  { value: "EUR", label: "EUR — Euro" },
];

type Props = {
  tenant: { name: string; slug: string; timezone: string; currency: string };
};

export function TenantSettingsForm({ tenant }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const timezones: SelectOption[] = (
    TIMEZONES.includes(tenant.timezone) ? TIMEZONES : [tenant.timezone, ...TIMEZONES]
  ).map((tz) => ({ value: tz, label: tz.replace(/_/g, " ") }));
  const currencies = CURRENCIES.some((c) => c.value === tenant.currency)
    ? CURRENCIES
    : [{ value: tenant.currency, label: tenant.currency }, ...CURRENCIES];

  const form = useForm<UpdateTenantSettingsInput>({
    resolver: zodResolver(updateTenantSettingsSchema),
    defaultValues: { name: tenant.name, timezone: tenant.timezone, currency: tenant.currency },
  });

  function onSubmit(values: UpdateTenantSettingsInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await updateTenantSettings(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Configuración guardada");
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
              <FieldLabel htmlFor="tenant-name">Nombre de la organización</FieldLabel>
              <Input id="tenant-name" {...field} aria-invalid={fieldState.invalid} />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Field>
          <FieldLabel htmlFor="tenant-slug">Identificador</FieldLabel>
          <Input id="tenant-slug" value={tenant.slug} readOnly disabled className="font-mono" />
          <FieldDescription>Se usa internamente; no se puede cambiar desde aquí.</FieldDescription>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="timezone"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="tenant-tz">Zona horaria</FieldLabel>
                <OptionSelect
                  id="tenant-tz"
                  value={field.value}
                  onChange={field.onChange}
                  options={timezones}
                  invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="currency"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="tenant-currency">Moneda</FieldLabel>
                <OptionSelect
                  id="tenant-currency"
                  value={field.value}
                  onChange={field.onChange}
                  options={currencies}
                  invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </div>
      </FieldGroup>
      <FormError error={serverError} />
      <div>
        <SubmitButton pending={pending}>Guardar cambios</SubmitButton>
      </div>
    </form>
  );
}
