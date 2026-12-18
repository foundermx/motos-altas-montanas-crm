"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { CatalogType } from "@/db/schema/catalogs";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createCatalogItem, updateCatalogItem } from "../actions/catalog-item-actions";
import { CATALOG_TYPE_SINGULAR } from "../catalog-type-labels";
import { catalogItemFormSchema, type CatalogItemFormValues } from "../schemas/catalog-item-schema";
import { ColorField } from "./color-field";

export type CatalogItemFormData = {
  id: string;
  label: string;
  color: string | null;
  stageId?: string | null;
};

type Props = {
  type: CatalogType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item?: CatalogItemFormData | null;
  /** Interaction outcomes: stages it may lead to ("Lleva a la etapa"). */
  stageOptions?: SelectOption[];
};

export function CatalogItemFormDialog({ type, open, onOpenChange, item, stageOptions }: Props) {
  const noun = CATALOG_TYPE_SINGULAR[type];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{item ? `Editar ${noun}` : `Nuevo ${noun}`}</DialogTitle>
          <DialogDescription>
            Los cambios aplican de inmediato en formularios y filtros.
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <CatalogItemForm
            type={type}
            item={item}
            stageOptions={stageOptions}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function CatalogItemForm({
  type,
  item,
  stageOptions,
  onDone,
}: {
  type: CatalogType;
  item?: CatalogItemFormData | null;
  stageOptions?: SelectOption[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const form = useForm<CatalogItemFormValues>({
    resolver: zodResolver(catalogItemFormSchema),
    defaultValues: {
      label: item?.label ?? "",
      color: item?.color ?? "",
      stageId: item?.stageId ?? "",
    },
  });

  function onSubmit(values: CatalogItemFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = item
        ? await updateCatalogItem({ id: item.id, type, ...values })
        : await createCatalogItem({ type, ...values });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success(item ? "Elemento actualizado" : "Elemento creado");
      onDone();
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
      <FieldGroup>
        <Controller
          control={form.control}
          name="label"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="ci-label">Etiqueta</FieldLabel>
              <Input id="ci-label" {...field} autoFocus aria-invalid={fieldState.invalid} />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="color"
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="ci-color">Color (opcional)</FieldLabel>
              <ColorField
                id="ci-color"
                value={field.value ?? ""}
                onChange={field.onChange}
                invalid={fieldState.invalid}
                allowEmpty
              />
              {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
            </Field>
          )}
        />
        {stageOptions ? (
          <Controller
            control={form.control}
            name="stageId"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="ci-stage">Lleva a la etapa (opcional)</FieldLabel>
                <OptionSelect
                  id="ci-stage"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  options={stageOptions}
                  emptyLabel="Ninguna"
                  invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Al registrar una interacción con este resultado se ofrece mover el prospecto a esa
                  etapa, si está más adelante en el pipeline. Una etapa de cancelación se ofrece
                  siempre y pide el motivo. Nuevo significa que no hubo contacto (ej. No contestó):
                  esa interacción no sirve para avanzar la etapa.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        ) : null}
      </FieldGroup>
      <FormError error={serverError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={pending}>
          Cancelar
        </Button>
        <SubmitButton pending={pending}>{item ? "Guardar" : "Crear"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}
