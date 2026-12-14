"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { StatusBadge } from "@/components/shared/status-badge";
import { SubmitButton } from "@/components/shared/submit-button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { LeadTemperature } from "@/db/schema/prospects";
import { TEMPERATURES, type TemperatureLabels } from "@/features/prospects/prospect-labels";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { updateTemperatureLabels } from "../actions/update-temperature-labels";
import {
  temperatureLabelsSchema,
  type TemperatureLabelsInput,
} from "../schemas/temperature-labels-schema";
import { ColorField } from "./color-field";

/** What each fixed level means (the rules never change, only names/colors). */
const MEANING: Record<LeadTemperature, string> = {
  cold: "Nivel 1 — teléfono, correo, origen y moto (todo lead los pide).",
  warm: "Nivel 2 — fecha de compra, correo, moto y método de pago (financiado: financiera y crédito).",
  hot: "Nivel 3 — además crédito aprobado o enganche apartado.",
};

export function TemperatureLabelsForm({ labels }: { labels: TemperatureLabels }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<TemperatureLabelsInput>({
    resolver: zodResolver(temperatureLabelsSchema),
    defaultValues: labels,
  });

  const watched = useWatch({ control: form.control });

  function onSubmit(values: TemperatureLabelsInput) {
    setServerError(null);
    startTransition(async () => {
      const result = await updateTemperatureLabels(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        setServerError(result.error);
        return;
      }
      toast.success("Temperaturas actualizadas");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex max-w-2xl flex-col gap-6"
      noValidate
    >
      <p className="text-muted-foreground">
        Siempre hay tres niveles con reglas fijas (las métricas dependen de ellas). Aquí puedes
        cambiar cómo se llaman y su color en todo el sistema.
      </p>
      {TEMPERATURES.map((t) => (
        <div
          key={t}
          className="bg-card ring-foreground/5 grid gap-4 rounded-2xl p-6 shadow-(--card-shadow) ring-1 sm:grid-cols-[1fr_240px]"
        >
          <Controller
            control={form.control}
            name={`${t}.label`}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`temp-${t}`}>Nombre</FieldLabel>
                <Input id={`temp-${t}`} {...field} aria-invalid={fieldState.invalid} />
                <FieldDescription>{MEANING[t]}</FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name={`${t}.color`}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`temp-${t}-color`}>Color</FieldLabel>
                <ColorField
                  id={`temp-${t}-color`}
                  value={field.value}
                  onChange={field.onChange}
                  invalid={fieldState.invalid}
                />
                <div>
                  <StatusBadge label={watched[t]?.label || "—"} color={field.value} size="sm" />
                </div>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </div>
      ))}
      <FormError error={serverError} />
      <div>
        <SubmitButton pending={pending}>Guardar temperaturas</SubmitButton>
      </div>
    </form>
  );
}
