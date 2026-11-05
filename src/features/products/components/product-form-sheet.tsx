"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createProduct } from "../actions/create-product";
import { updateProduct } from "../actions/update-product";
import {
  PRODUCT_MIN_YEAR,
  productFormSchema,
  productMaxYear,
  type ProductFormValues,
} from "../schemas/product-schema";

export type ProductFormData = {
  id: string;
  name: string;
  brand: string | null;
  model: string | null;
  year: number | null;
  price: string | null;
  description: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the sheet edits; otherwise it creates. */
  product?: ProductFormData | null;
  currency: string;
};

function toValues(product?: ProductFormData | null): ProductFormValues {
  return {
    name: product?.name ?? "",
    brand: product?.brand ?? "",
    model: product?.model ?? "",
    year: product?.year ? String(product.year) : "",
    price: product?.price ? String(Number(product.price)) : "",
    description: product?.description ?? "",
  };
}

export function ProductFormSheet({ open, onOpenChange, product, currency }: Props) {
  const isEdit = Boolean(product);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Editar producto" : "Nuevo producto"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Actualiza los datos del producto."
              : "Registra un producto del catálogo comercial."}
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open so the form initializes from props without effects. */}
        {open ? (
          <ProductForm product={product} currency={currency} onDone={() => onOpenChange(false)} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ProductForm({
  product,
  currency,
  onDone,
}: {
  product?: ProductFormData | null;
  currency: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const isEdit = Boolean(product);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: toValues(product),
  });

  function onSubmit(values: ProductFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = product
        ? await updateProduct({ id: product.id, ...values })
        : await createProduct(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success(isEdit ? "Producto actualizado" : "Producto creado");
      onDone();
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <div className="flex-1 overflow-y-auto px-6 py-2">
        <FieldGroup>
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="product-name">Nombre</FieldLabel>
                <Input
                  id="product-name"
                  {...field}
                  autoFocus
                  placeholder="Ej. Italika FT150"
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <Controller
              control={form.control}
              name="brand"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="product-brand">Marca</FieldLabel>
                  <Input id="product-brand" {...field} aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="model"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="product-model">Modelo</FieldLabel>
                  <Input id="product-model" {...field} aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Controller
              control={form.control}
              name="year"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="product-year">Año</FieldLabel>
                  <Input
                    id="product-year"
                    {...field}
                    inputMode="numeric"
                    min={PRODUCT_MIN_YEAR}
                    max={productMaxYear()}
                    placeholder={String(productMaxYear() - 1)}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="price"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="product-price">Precio ({currency})</FieldLabel>
                  <Input
                    id="product-price"
                    {...field}
                    inputMode="decimal"
                    placeholder="0.00"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
          </div>
          <Controller
            control={form.control}
            name="description"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="product-description">Descripción</FieldLabel>
                <Textarea
                  id="product-description"
                  rows={4}
                  {...field}
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Características, colores disponibles, notas de venta.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <FormError error={serverError} />
        </FieldGroup>
      </div>
      <SheetFooter className="flex-row justify-end gap-2 border-t">
        <SheetClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            Cancelar
          </Button>
        </SheetClose>
        <SubmitButton pending={pending}>
          {isEdit ? "Guardar cambios" : "Crear producto"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}
