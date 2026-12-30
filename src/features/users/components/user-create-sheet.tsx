"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ComponentProps, useState, useTransition } from "react";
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
import { useDraftOpen, useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { requiresBranch } from "@/lib/permissions/scope";

import { createUser } from "../actions/create-user";
import { InviteLinkDialog, type InviteShare } from "./invite-link-dialog";
import { createUserFormSchema, type CreateUserFormValues } from "../schemas/user-schema";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Roles the actor may assign (server-derived). A single role renders locked. */
  assignableRoles: Role[];
  /** Branches in the actor's scope. A single branch renders locked. */
  branches: BranchOption[];
};

export function UserCreateSheet({ open, onOpenChange, assignableRoles, branches }: Props) {
  const [invite, setInvite] = useState<InviteShare | null>(null);
  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="flex w-full flex-col gap-0 sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>Nuevo usuario</SheetTitle>
            <SheetDescription>
              Le enviaremos un enlace para que cree su propia contraseña. Un correo que ya pertenece
              a otra organización no se puede agregar.
            </SheetDescription>
          </SheetHeader>
          {open ? (
            <UserCreateForm
              assignableRoles={assignableRoles}
              branches={branches}
              onDone={() => onOpenChange(false)}
              onInvite={setInvite}
            />
          ) : null}
        </SheetContent>
      </Sheet>
      <InviteLinkDialog invite={invite} onClose={() => setInvite(null)} />
    </>
  );
}

/** Trigger that owns its sheet, so the page can place it anywhere. Children replace the default label. */
export function UserCreateButton({
  assignableRoles,
  branches,
  children,
  ...buttonProps
}: Omit<Props, "open" | "onOpenChange"> & ComponentProps<typeof Button>) {
  // Reopens after a refresh with what was typed (hooks/use-draft.tsx).
  const [open, setOpen] = useDraftOpen(DRAFT_KEY);
  return (
    <>
      <Button {...buttonProps} onClick={() => setOpen(true)}>
        {children ?? (
          <>
            <Plus />
            Nuevo usuario
          </>
        )}
      </Button>
      <UserCreateSheet
        open={open}
        onOpenChange={setOpen}
        assignableRoles={assignableRoles}
        branches={branches}
      />
    </>
  );
}

const DRAFT_KEY = "user:new";

function UserCreateForm({
  assignableRoles,
  branches,
  onDone,
  onInvite,
}: Omit<Props, "open" | "onOpenChange"> & {
  onDone: () => void;
  onInvite: (invite: InviteShare) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const lockedRole = assignableRoles.length === 1 ? assignableRoles[0] : undefined;
  const lockedBranch = branches.length === 1 ? branches[0] : undefined;

  const form = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      name: "",
      email: "",
      role: lockedRole ?? ("seller" satisfies Role),
      branchId: lockedBranch?.id ?? "",
      whatsappPhone: "",
    },
  });
  const clearDraft = useFormDraft(form, DRAFT_KEY, [
    ...(lockedRole ? (["role"] as const) : []),
    ...(lockedBranch ? (["branchId"] as const) : []),
  ]);
  const role = useWatch({ control: form.control, name: "role" });
  const showBranch = requiresBranch(role);

  function onSubmit(values: CreateUserFormValues) {
    setServerError(null);
    startTransition(async () => {
      const result = await createUser({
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
      const { inviteUrl, welcomeEmailSent } = result.data;
      if (inviteUrl) {
        onInvite({
          name: values.name,
          url: inviteUrl,
          phone: values.whatsappPhone || null,
          emailed: welcomeEmailSent,
        });
      } else toast.success("Usuario agregado. Entra con la contraseña que ya tenía.");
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
                <FieldLabel htmlFor="user-name">Nombre</FieldLabel>
                <Input id="user-name" {...field} autoFocus aria-invalid={fieldState.invalid} />
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="user-email">Correo</FieldLabel>
                <Input
                  id="user-email"
                  type="email"
                  autoComplete="off"
                  inputMode="email"
                  {...field}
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
                <FieldLabel htmlFor="user-whatsapp">WhatsApp (opcional)</FieldLabel>
                <Input
                  id="user-whatsapp"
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
                <FieldLabel htmlFor="user-role">Rol</FieldLabel>
                <Select
                  value={field.value}
                  onValueChange={field.onChange}
                  disabled={Boolean(lockedRole)}
                >
                  <SelectTrigger
                    id="user-role"
                    className="w-full"
                    aria-invalid={fieldState.invalid}
                  >
                    <SelectValue placeholder="Selecciona un rol" />
                  </SelectTrigger>
                  <SelectContent>
                    {assignableRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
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
                  <FieldLabel htmlFor="user-branch">Sucursal</FieldLabel>
                  <Select
                    value={field.value ?? ""}
                    onValueChange={field.onChange}
                    disabled={Boolean(lockedBranch)}
                  >
                    <SelectTrigger
                      id="user-branch"
                      className="w-full"
                      aria-invalid={fieldState.invalid}
                    >
                      <SelectValue placeholder="Selecciona una sucursal" />
                    </SelectTrigger>
                    <SelectContent>
                      {branches.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {branches.length === 0 ? (
                    <FieldDescription>No hay sucursales activas disponibles.</FieldDescription>
                  ) : null}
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
          Crear e invitar
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}
