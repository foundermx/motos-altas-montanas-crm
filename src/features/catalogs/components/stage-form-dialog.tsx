"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { OptionSelect } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createStage, updateStage } from "../actions/stage-actions";
import { CATEGORY_OPTIONS } from "../category-labels";
import { stageFormSchema, type StageFormValues } from "../schemas/stage-schema";
import { ColorField } from "./color-field";

export type StageFormData = {
  id: string;
  name: string;
  color: string;
  category: StageFormValues["category"];
  isDefault: boolean;
  isActive: boolean;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stage?: StageFormData | null;
};

export function StageFormDialog({ open, onOpenChange, stage }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{stage ? "Editar etapa" : "Nueva etapa"}</DialogTitle>
          <DialogDescription>
            El nombre y el color son libres; la categoría define cómo se cuenta la etapa en métricas
            y embudo.
          </DialogDescription>
        </DialogHeader>
        {open ? <StageForm stage={stage} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function StageForm({ stage, onDone }: { stage?: StageFormData | null; onDone: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<StageFormValues>({
    resolver: zodResolver(stageFormSchema),
    defaultValues: {
      name: stage?.name ?? "",
      color: stage?.color ?? "#3b82f6",
      category: stage?.category ?? "new",
      isDefault: stage?.isDefault ?? false,
    },
  });

  function onSubmit(values: StageFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = stage
        ? await updateStage({ id: stage.id, ...values })
        : await createStage(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success(stage ? "Etapa actualizada" : "Etapa creada");
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="name"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="stage-name">Nombre</FieldLabel>
              <Input id="stage-name" {...field} autoFocus aria-invalid={fieldState.invalid} />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="color"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="stage-color">Color</FieldLabel>
                <ColorField
                  id="stage-color"
                  value={field.value}
                  onChange={field.onChange}
                  invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="category"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="stage-category">Categoría</FieldLabel>
                <OptionSelect
                  id="stage-category"
                  value={field.value}
                  onChange={field.onChange}
                  options={CATEGORY_OPTIONS}
                  invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </div>
        <Controller
          control={form.control}
          name="isDefault"
          render={({ field }) => (
            <Field orientation="horizontal">
              <Checkbox
                id="stage-default"
                checked={field.value}
                onCheckedChange={(v) => field.onChange(Boolean(v))}
                disabled={stage?.isDefault || (stage ? !stage.isActive : false)}
              />
              <div>
                <FieldLabel htmlFor="stage-default">Etapa por defecto</FieldLabel>
                <FieldDescription>
                  Los prospectos nuevos inician aquí. Solo puede haber una.
                </FieldDescription>
              </div>
            </Field>
          )}
        />
      </FieldGroup>
      <FormError error={serverError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <SubmitButton pending={pending}>{stage ? "Guardar" : "Crear etapa"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
