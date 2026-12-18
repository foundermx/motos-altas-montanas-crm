"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  Controller,
  useFieldArray,
  useWatch,
  type Control,
  type FieldErrors,
} from "react-hook-form";

import { OptionCombobox } from "@/components/shared/option-combobox";
import type { SelectOption } from "@/components/shared/option-select";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

import type { ProspectFormValues } from "../schemas/prospect-schema";
import { ONE_UNIT_UNLESS_CASH } from "../services/product-lines";

type Props = {
  control: Control<ProspectFormValues>;
  errors: FieldErrors<ProspectFormValues>;
  options: SelectOption[];
  /** Several motos / units are only allowed for cash purchases. */
  allowMultiple: boolean;
  /** Called after a line changes, so a list error ("solo de contado") clears once fixed. */
  onLinesChange?: () => void;
};

/**
 * Motos of interest: one moto (one unit) by default; for cash purchases the seller can add more
 * models and set the quantity of each (fleets). Rules live in `services/product-lines.ts`.
 */
export function ProductLinesField({
  control,
  errors,
  options,
  allowMultiple,
  onLinesChange,
}: Props) {
  const { fields, append, remove } = useFieldArray({ control, name: "products" });
  // A second unit without cash is flagged while typing, not only on submit (same rule as the server).
  const lines = useWatch({ control, name: "products" });
  const tooMany =
    !allowMultiple && lines.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0) > 1;
  const listError =
    errors.products?.root?.message ??
    errors.products?.message ??
    (tooMany ? ONE_UNIT_UNLESS_CASH : undefined);

  return (
    <Field data-invalid={Boolean(listError)} className="min-w-0 sm:col-span-2">
      <FieldLabel htmlFor="p-product-0" data-required>
        {fields.length > 1 ? "Motos de interés" : "Moto de interés"}
      </FieldLabel>
      {options.length === 0 ? (
        <p className="text-muted-foreground text-sm">No hay motos activas en el catálogo.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {fields.map((line, index) => (
            <div key={line.id} className="flex items-start gap-2">
              <Controller
                control={control}
                name={`products.${index}.productId`}
                render={({ field, fieldState }) => (
                  <div className="min-w-0 flex-1">
                    <OptionCombobox
                      id={`p-product-${index}`}
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={options}
                      placeholder="Selecciona la moto"
                      searchPlaceholder="Buscar marca o modelo…"
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </div>
                )}
              />
              <Controller
                control={control}
                name={`products.${index}.quantity`}
                render={({ field, fieldState }) => {
                  // 0 (or less) is flagged while typing too, like a second unit (47); server: min 1.
                  const typed = String(lines[index]?.quantity ?? "");
                  const tooFew = typed !== "" && !(Number(typed) >= 1);
                  const error = fieldState.error?.message ?? (tooFew ? "Mínimo 1" : undefined);
                  return (
                    <div className="w-20 shrink-0">
                      <Input
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          onLinesChange?.();
                        }}
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={allowMultiple ? undefined : 1}
                        aria-label="Cantidad"
                        aria-invalid={Boolean(error) || tooMany}
                      />
                      {error ? <FieldError>{error}</FieldError> : null}
                    </div>
                  );
                }}
              />
              {fields.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar moto"
                  onClick={() => {
                    remove(index);
                    onLinesChange?.();
                  }}
                >
                  <Trash2 />
                </Button>
              ) : null}
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!allowMultiple}
              onClick={() => {
                append({ productId: "", quantity: "1" });
                onLinesChange?.();
              }}
            >
              <Plus />
              Agregar otra moto
            </Button>
          </div>
        </div>
      )}
      <FieldDescription>
        Una moto por prospecto. Varias motos o más de una unidad solo con pago de contado.
      </FieldDescription>
      {listError ? <FieldError>{listError}</FieldError> : null}
    </Field>
  );
}
