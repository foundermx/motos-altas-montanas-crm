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
import { TEMPERATURES, type TemperatureLabels } from "@/features/prospects/prospect-labels";
import { temperatureRequirements } from "@/features/prospects/services/temperature";
import type { ActionError } from "@/lib/actions/action-result";
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { updateTemperatureLabels } from "../actions/update-temperature-labels";
import {
  temperatureLabelsSchema,
  type TemperatureLabelsInput,
} from "../schemas/temperature-labels-schema";

export function TemperatureLabelsForm({ labels }: { labels: TemperatureLabels }) {
  /** What each fixed level means (the rules never change, only names). */
  const meaning = temperatureRequirements(labels);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<TemperatureLabelsInput>({
    resolver: zodResolver(temperatureLabelsSchema),
    defaultValues: {
      cold: { label: labels.cold.label },
      warm: { label: labels.warm.label },
      hot: { label: labels.hot.label },
    },
  });
  // Saving resets the form to the new values, which drops the draft too.
  useFormDraft(form, "temperature-labels");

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
      form.reset(values);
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
        cambiar cómo se llaman en todo el sistema.
      </p>
      {TEMPERATURES.map((t) => (
        <div
          key={t}
          className="bg-card ring-foreground/5 grid gap-4 rounded-2xl p-6 shadow-(--card-shadow) ring-1 sm:grid-cols-[1fr_auto]"
        >
          <Controller
            control={form.control}
            name={`${t}.label`}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`temp-${t}`}>Nombre</FieldLabel>
                <Input id={`temp-${t}`} {...field} aria-invalid={fieldState.invalid} />
                <FieldDescription>
                  Nivel {TEMPERATURES.indexOf(t) + 1} — {meaning[t]}.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <div className="self-center">
            <StatusBadge label={watched[t]?.label || "—"} color={labels[t].color} size="sm" />
          </div>
        </div>
      ))}
      <FormError error={serverError} />
      <div>
        <SubmitButton pending={pending} dirty={form.formState.isDirty}>
          Guardar temperaturas
        </SubmitButton>
      </div>
    </form>
  );
}
