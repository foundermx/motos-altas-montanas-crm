"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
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
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createBranch } from "../actions/create-branch";
import { updateBranch } from "../actions/update-branch";
import { branchFormSchema, type BranchFormValues } from "../schemas/branch-schema";

export type BranchFormData = {
  id: string;
  name: string;
  code: string | null;
  address: string | null;
  city: string | null;
  phone: string | null;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** When provided the sheet edits; otherwise it creates. */
  branch?: BranchFormData | null;
  /** Same key as the `useDraftDialog` that opens it: what was typed survives a refresh. */
  draftKey: string;
};

function toValues(branch?: BranchFormData | null): BranchFormValues {
  return {
    name: branch?.name ?? "",
    code: branch?.code ?? "",
    address: branch?.address ?? "",
    city: branch?.city ?? "",
    phone: branch?.phone ?? "",
  };
}

/**
 * Reference form pattern: react-hook-form + zodResolver for instant feedback, then the
 * server action re-validates with the server schema and returns an ActionResult.
 */
export function BranchFormSheet({ open, onOpenChange, branch, draftKey }: Props) {
  const isEdit = Boolean(branch);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Editar sucursal" : "Nueva sucursal"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Actualiza los datos de la sucursal."
              : "Registra una nueva sucursal de la organización."}
          </SheetDescription>
        </SheetHeader>
        {/* Mounted only while open so the form initializes from props without effects. */}
        {open ? (
          <BranchForm branch={branch} draftKey={draftKey} onDone={() => onOpenChange(false)} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function BranchForm({
  branch,
  draftKey,
  onDone,
}: {
  branch?: BranchFormData | null;
  draftKey: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const isEdit = Boolean(branch);

  const form = useForm<BranchFormValues>({
    resolver: zodResolver(branchFormSchema),
    defaultValues: toValues(branch),
  });
  const clearDraft = useFormDraft(form, draftKey);

  function onSubmit(values: BranchFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = branch
        ? await updateBranch({ id: branch.id, ...values })
        : await createBranch(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      clearDraft();
      toast.success(isEdit ? "Sucursal actualizada" : "Sucursal creada");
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
                <FieldLabel htmlFor="branch-name">Nombre</FieldLabel>
                <Input id="branch-name" {...field} autoFocus aria-invalid={fieldState.invalid} />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <div className="grid grid-cols-2 gap-4">
            <Controller
              control={form.control}
              name="code"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="branch-code">Código</FieldLabel>
                  <Input
                    id="branch-code"
                    {...field}
                    placeholder="CEN"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="phone"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="branch-phone">Teléfono</FieldLabel>
                  <Input
                    id="branch-phone"
                    {...field}
                    inputMode="tel"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
          </div>
          <Controller
            control={form.control}
            name="city"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="branch-city">Ciudad</FieldLabel>
                <Input id="branch-city" {...field} aria-invalid={fieldState.invalid} />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="address"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="branch-address">Dirección</FieldLabel>
                <Textarea
                  id="branch-address"
                  rows={3}
                  {...field}
                  aria-invalid={fieldState.invalid}
                />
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
          {isEdit ? "Guardar cambios" : "Crear sucursal"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}
