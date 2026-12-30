"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { FormError } from "@/components/shared/form-error";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import type { ActionError } from "@/lib/actions/action-result";
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { requiresBranch } from "@/lib/permissions/scope";

import { updateMembership } from "../actions/update-membership";
import {
  updateMembershipFormSchema,
  type UpdateMembershipFormValues,
} from "../schemas/user-schema";

export type MembershipEditData = {
  id: string;
  name: string;
  email: string;
  role: Role;
  branchId: string | null;
  branchName: string | null;
  whatsappPhone: string | null;
  /** Own membership: only the name is editable. */
  isSelf: boolean;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  membership: MembershipEditData | null;
  assignableRoles: Role[];
  branches: BranchOption[];
  /** Same key as the `useDraftDialog` that opens it: what was typed survives a refresh. */
  draftKey: string;
};

export function MembershipEditSheet({
  open,
  onOpenChange,
  membership,
  assignableRoles,
  branches,
  draftKey,
}: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Editar usuario</SheetTitle>
          <SheetDescription>{membership?.email ?? ""}</SheetDescription>
        </SheetHeader>
        {open && membership ? (
          <MembershipEditForm
            membership={membership}
            assignableRoles={assignableRoles}
            branches={branches}
            draftKey={draftKey}
            onDone={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function MembershipEditForm({
  membership,
  assignableRoles,
  branches,
  draftKey,
  onDone,
}: {
  membership: MembershipEditData;
  assignableRoles: Role[];
  branches: BranchOption[];
  draftKey: string;
  onDone: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const lockRoleAndBranch = membership.isSelf;
  // Keep the current role/branch selectable even when outside the assignable set (e.g. inactive branch).
  const roleOptions = assignableRoles.includes(membership.role)
    ? assignableRoles
    : [membership.role, ...assignableRoles];
  const branchOptions =
    membership.branchId && !branches.some((b) => b.id === membership.branchId)
      ? [{ id: membership.branchId, name: membership.branchName ?? "Sucursal" }, ...branches]
      : branches;

  const form = useForm<UpdateMembershipFormValues>({
    resolver: zodResolver(updateMembershipFormSchema),
    defaultValues: {
      name: membership.name,
      role: membership.role,
      branchId: membership.branchId ?? "",
      whatsappPhone: membership.whatsappPhone ?? "",
    },
  });
  const clearDraft = useFormDraft(form, draftKey);
  const role = useWatch({ control: form.control, name: "role" });
  const showBranch = requiresBranch(role);

  function onSubmit(values: UpdateMembershipFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await updateMembership({
        id: membership.id,
        ...values,
        branchId: requiresBranch(values.role) ? values.branchId : null,
      });
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      clearDraft();
      toast.success("Usuario actualizado");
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
                <FieldLabel htmlFor="membership-name">Nombre</FieldLabel>
                <Input
                  id="membership-name"
                  {...field}
                  autoFocus
                  aria-invalid={fieldState.invalid}
                />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="whatsappPhone"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="membership-whatsapp">WhatsApp (opcional)</FieldLabel>
                <Input
                  id="membership-whatsapp"
                  {...field}
                  inputMode="tel"
                  aria-invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Para el resumen diario de pendientes a las 8:00.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="role"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="membership-role">Rol</FieldLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={lockRoleAndBranch || roleOptions.length === 1}
                >
                  <SelectTrigger
                    id="membership-role"
                    className="w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Selecciona un rol" />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {lockRoleAndBranch ? (
                  <FieldDescription>No puedes cambiar tu propio rol ni sucursal.</FieldDescription>
                ) : null}
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          {showBranch ? (
            <Controller
              control={form.control}
              name="branchId"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="membership-branch">Sucursal</FieldLabel>
                  <Select
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                    // Only lock when the single option is already chosen: an empty value (e.g. admin →
                    // seller) must stay selectable or the required branch can never be set.
                    disabled={
                      lockRoleAndBranch ||
                      (branchOptions.length === 1 && field.value === branchOptions[0]?.id)
                    }
                  >
                    <SelectTrigger
                      id="membership-branch"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue placeholder="Selecciona una sucursal" />
                    </SelectTrigger>
                    <SelectContent>
                      {branchOptions.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
          ) : null}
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
          Guardar cambios
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}
