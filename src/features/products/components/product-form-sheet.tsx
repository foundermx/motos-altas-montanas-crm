"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { OptionCombobox } from "@/components/shared/option-combobox";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { ProductType } from "@/db/schema/products";
import type { ActionError } from "@/lib/actions/action-result";
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { formatCurrency } from "@/lib/utils/format";

import { createProduct } from "../actions/create-product";
import { updateProduct } from "../actions/update-product";
import {
  PRODUCT_MIN_YEAR,
  PRODUCT_TYPE_LABELS,
  productFormSchema,
  productMaxYear,
  productPriceSchema,
  type ProductFormValues,
} from "../schemas/product-schema";
import type { ProductListItem } from "../queries/list-products";
import { shrinkPhoto } from "../services/shrink-photo";
import { ProductPicture } from "./product-picture";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the sheet edits; otherwise it creates. */
  product?: ProductListItem | null;
  currency: string;
  /** Brands already in the catalog. */
  brands: string[];
  /** Same key as the `useDraftOpen` that opens it: what was typed survives a refresh. */
  draftKey: string;
};

function toValues(product?: ProductListItem | null): ProductFormValues {
  return {
    name: product?.name ?? "",
    type: product?.type ?? "",
    brand: product?.brand ?? "",
    model: product?.model ?? "",
    year: product?.year ? String(product.year) : "",
    price: product?.price ? String(Number(product.price)) : "",
    description: product?.description ?? "",
  };
}

export function ProductFormSheet({
  open,
  onOpenChange,
  product,
  currency,
  brands,
  draftKey,
}: Props) {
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
          <ProductForm
            product={product}
            currency={currency}
            brands={brands}
            draftKey={draftKey}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ProductForm({
  product,
  currency,
  brands,
  draftKey,
  onDone,
}: {
  product?: ProductListItem | null;
  currency: string;
  brands: string[];
  draftKey: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const isEdit = Boolean(product);
  /** `undefined` = as stored, `null` = removed, data URL = new one. */
  const [photo, setPhoto] = useState<string | null | undefined>(undefined);
  const [photoError, setPhotoError] = useState<string | null>(null);

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: toValues(product),
  });
  // ponytail: the photo is not kept (too heavy for the tab's storage); it is picked again.
  const clearDraft = useFormDraft(form, draftKey);

  const draft = useWatch({ control: form.control });
  const preview = {
    id: product?.id ?? "",
    name: draft.name || "Nombre de la moto",
    type: (draft.type || null) as ProductType | null,
    photoUpdatedAt: product?.photoUpdatedAt ?? null,
  };
  const price = productPriceSchema.safeParse(draft.price);
  const hasPhoto = photo === undefined ? preview.photoUpdatedAt !== null : photo !== null;

  async function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await shrinkPhoto(file));
    } catch {
      setPhotoError("No se pudo leer la imagen: usa una foto JPG o PNG");
    }
  }

  function onSubmit(values: ProductFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = product
        ? await updateProduct({ id: product.id, ...values, photo })
        : await createProduct({ ...values, photo });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        setPhotoError(result.error.fieldErrors?.photo?.[0] ?? null);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      clearDraft();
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
          <p className="text-muted-foreground text-sm">
            Los campos con <span className="text-destructive">*</span> son obligatorios.
          </p>
          <Card size="sm" aria-label="Vista previa" data-testid="product-preview">
            <CardContent className="flex items-center gap-4">
              <ProductPicture
                product={preview}
                src={photo === undefined ? undefined : photo}
                className="size-24 shrink-0"
              />
              <div className="min-w-0">
                <p className="truncate text-lg font-medium">{preview.name}</p>
                <p className="text-muted-foreground truncate text-sm">
                  {[draft.brand, draft.model, draft.year].filter(Boolean).join(" · ") || "Marca"}
                </p>
                <p className="text-2xl font-bold tabular-nums">
                  {formatCurrency(price.success ? price.data : null, currency)}
                </p>
              </div>
            </CardContent>
          </Card>
          <Field data-invalid={Boolean(photoError)}>
            <FieldLabel htmlFor="product-photo">Foto (opcional)</FieldLabel>
            <div className="flex flex-wrap items-center gap-2">
              <Input
                id="product-photo"
                type="file"
                accept="image/*"
                className="flex-1 cursor-pointer pt-2"
                onChange={(e) => void pickPhoto(e.target.files?.[0])}
              />
              {hasPhoto ? (
                <Button type="button" variant="outline" onClick={() => setPhoto(null)}>
                  Quitar foto
                </Button>
              ) : null}
            </div>
            <FieldDescription>Sin foto se muestra la silueta de su tipo.</FieldDescription>
            {photoError ? <FieldError>{photoError}</FieldError> : null}
          </Field>
          <Controller
            control={form.control}
            name="type"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldTitle data-required="">Tipo</FieldTitle>
                <ToggleGroup
                  type="single"
                  variant="outline"
                  spacing={2}
                  className="w-full"
                  aria-label="Tipo"
                  value={field.value}
                  onValueChange={(v) => v && field.onChange(v)}
                >
                  {Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => (
                    <ToggleGroupItem
                      key={value}
                      value={value}
                      className="data-[state=on]:border-primary/60 h-11 flex-1 rounded-full data-[state=on]:bg-(--tint)"
                    >
                      {label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="product-name" data-required>
                  Nombre
                </FieldLabel>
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
                  <FieldLabel htmlFor="product-brand" data-required>
                    Marca
                  </FieldLabel>
                  <OptionCombobox
                    id="product-brand"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={brands.map((b) => ({ value: b, label: b }))}
                    placeholder="Elige la marca"
                    searchPlaceholder="Busca o escribe una nueva…"
                    emptyText="Escribe la marca"
                    createLabel="Agregar marca"
                    invalid={fieldState.invalid}
                  />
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
                  <FieldLabel htmlFor="product-price" data-required>
                    Precio ({currency})
                  </FieldLabel>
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
        <SubmitButton pending={pending} dirty={form.formState.isDirty}>
          {isEdit ? "Guardar cambios" : "Crear producto"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}
