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
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ActionError } from "@/lib/actions/action-result";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";

import { createProspect } from "../actions/create-prospect";
import { updateProspect } from "../actions/update-prospect";
import { prospectFormSchema, type ProspectFormValues } from "../schemas/prospect-schema";

export type AssigneeOption = {
  id: string;
  name: string;
  branchId: string | null;
  tenantWide: boolean;
};

export type ProspectFormOptions = {
  contactMethods: SelectOption[];
  sources: SelectOption[];
  stages: SelectOption[];
  products: SelectOption[];
  /** Branch options for tenant-wide roles; `null` when the branch is pinned. */
  branches: SelectOption[] | null;
  /** Pinned branch (branch-scoped roles). */
  pinnedBranch: { id: string; name: string } | null;
  /** Members the actor may assign. Sellers receive only themselves. */
  assignees: AssigneeOption[];
  /** Sellers cannot choose the assignee. */
  assigneeLocked: boolean;
  defaultStageId: string;
};

export type ProspectFormInitial = Partial<ProspectFormValues> & { id?: string };

type Props = {
  mode: "create" | "edit";
  options: ProspectFormOptions;
  initial?: ProspectFormInitial;
  currentUserId: string;
  onDone?: () => void;
  onCancel?: () => void;
};

function assigneeOptionsForBranch(assignees: AssigneeOption[], branchId: string): SelectOption[] {
  return assignees
    .filter((a) => a.tenantWide || a.branchId === branchId)
    .map((a) => ({ value: a.id, label: a.name }));
}

/**
 * Create/edit prospect form (react-hook-form + Zod). In edit mode branch, assignee and stage are
 * managed through their dedicated actions (assign / transfer / change stage), not here.
 */
export function ProspectForm({ mode, options, initial, currentUserId, onDone, onCancel }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const initialBranch =
    initial?.branchId || options.pinnedBranch?.id || options.branches?.[0]?.value || "";
  const form = useForm<ProspectFormValues>({
    resolver: zodResolver(prospectFormSchema),
    defaultValues: {
      firstName: initial?.firstName ?? "",
      lastName: initial?.lastName ?? "",
      phone: initial?.phone ?? "",
      email: initial?.email ?? "",
      contactMethodId: initial?.contactMethodId ?? "",
      sourceId: initial?.sourceId ?? "",
      branchId: initialBranch,
      assignedUserId: initial?.assignedUserId ?? (options.assigneeLocked ? currentUserId : ""),
      stageId: initial?.stageId ?? options.defaultStageId,
      productIds: initial?.productIds ?? [],
      notes: initial?.notes ?? "",
    },
  });

  const branchId = form.watch("branchId");
  const assigneeOptions = assigneeOptionsForBranch(options.assignees, branchId ?? "");

  function onSubmit(values: ProspectFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result =
        mode === "edit" && initial?.id
          ? await updateProspect({ ...values, id: initial.id })
          : await createProspect(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success(mode === "edit" ? "Prospecto actualizado" : "Prospecto creado");
      if (onDone) onDone();
      if (mode === "create") {
        router.push(`/prospects/${result.data.id}`);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
      <FieldSet>
        <FieldLegend>Contacto</FieldLegend>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="firstName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-first">Nombre</FieldLabel>
                  <Input id="p-first" {...field} autoFocus aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="lastName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-last">Apellido</FieldLabel>
                  <Input id="p-last" {...field} aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="phone"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-phone">Teléfono</FieldLabel>
                  <Input
                    id="p-phone"
                    {...field}
                    inputMode="tel"
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="email"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-email">Correo</FieldLabel>
                  <Input id="p-email" {...field} type="email" aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="contactMethodId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-contact">Método de contacto</FieldLabel>
                  <OptionSelect
                    id="p-contact"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={options.contactMethods}
                    emptyLabel="Sin especificar"
                    invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="sourceId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-source">Fuente</FieldLabel>
                  <OptionSelect
                    id="p-source"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={options.sources}
                    emptyLabel="Sin especificar"
                    invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
          </div>
        </FieldGroup>
      </FieldSet>

      {mode === "create" ? (
        <FieldSet>
          <FieldLegend>Asignación</FieldLegend>
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-3">
              <Controller
                control={form.control}
                name="branchId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="p-branch">Sucursal</FieldLabel>
                    {options.branches ? (
                      <OptionSelect
                        id="p-branch"
                        value={field.value ?? ""}
                        onChange={(v) => {
                          field.onChange(v);
                          form.setValue("assignedUserId", "");
                        }}
                        options={options.branches}
                        invalid={fieldState.invalid}
                      />
                    ) : (
                      <Input
                        id="p-branch"
                        value={options.pinnedBranch?.name ?? ""}
                        readOnly
                        disabled
                      />
                    )}
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="assignedUserId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="p-assignee">Vendedor responsable</FieldLabel>
                    <OptionSelect
                      id="p-assignee"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={assigneeOptions}
                      emptyLabel={options.assigneeLocked ? undefined : "Sin asignar"}
                      disabled={options.assigneeLocked}
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="stageId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="p-stage">Etapa inicial</FieldLabel>
                    <OptionSelect
                      id="p-stage"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={options.stages}
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
            </div>
          </FieldGroup>
        </FieldSet>
      ) : null}

      <FieldSet>
        <FieldLegend>Interés comercial</FieldLegend>
        <FieldGroup>
          <Controller
            control={form.control}
            name="productIds"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel>Productos de interés</FieldLabel>
                <FieldDescription>
                  El primero seleccionado se marca como principal.
                </FieldDescription>
                {options.products.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    No hay productos activos en el catálogo.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {options.products.map((p) => {
                      const selected = field.value ?? [];
                      const checked = selected.includes(p.value);
                      const isPrimary = selected[0] === p.value;
                      return (
                        <label
                          key={p.value}
                          className="hover:bg-muted/50 flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm"
                        >
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) => {
                              field.onChange(
                                next
                                  ? [...selected, p.value]
                                  : selected.filter((id) => id !== p.value),
                              );
                            }}
                          />
                          <span className="truncate">{p.label}</span>
                          {isPrimary ? (
                            <span className="text-muted-foreground ml-auto text-xs">principal</span>
                          ) : null}
                        </label>
                      );
                    })}
                  </div>
                )}
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="notes"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="p-notes">Notas</FieldLabel>
                <Textarea id="p-notes" rows={4} {...field} aria-invalid={fieldState.invalid} />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </FieldGroup>
      </FieldSet>

      <FormError error={serverError} />

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            Cancelar
          </Button>
        ) : null}
        <SubmitButton pending={pending}>
          {mode === "edit" ? "Guardar cambios" : "Crear prospecto"}
        </SubmitButton>
      </div>
    </form>
  );
}
