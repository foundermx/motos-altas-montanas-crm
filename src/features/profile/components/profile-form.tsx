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
import { PhoneChangeRequestDialog } from "@/features/phone-changes/components/phone-change-request-dialog";
import type { ActionError } from "@/lib/actions/action-result";
import { useDraftOpen, useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { formatDateTime } from "@/lib/utils/format";

import { updateProfile } from "../actions/update-profile";
import { updateProfileFormSchema, type UpdateProfileFormValues } from "../schemas/profile-schema";

/**
 * How the member may touch their WhatsApp number (`features/phone-changes/services/phone-rules`):
 * `free` changes it at will; `captureOnce` (a seller without one) sets it a single time; `locked`
 * (a seller who has one) only asks for a change, and sees the pending request if there is one.
 */
export type ProfilePhoneAccess =
  | { mode: "free" }
  | { mode: "captureOnce" }
  | { mode: "locked"; pendingRequest: { requestedPhone: string; createdAt: string } | null };

type Props = {
  user: { name: string; email: string; whatsappPhone: string | null };
  roleLabel: string;
  branchName: string | null;
  phoneAccess: ProfilePhoneAccess;
};

const PHONE_DRAFT = "profile:phone-change";

export function ProfileForm({ user, roleLabel, branchName, phoneAccess }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const [requestOpen, setRequestOpen] = useDraftOpen(PHONE_DRAFT);
  const locked = phoneAccess.mode === "locked";

  const form = useForm<UpdateProfileFormValues>({
    resolver: zodResolver(updateProfileFormSchema),
    defaultValues: { name: user.name, whatsappPhone: user.whatsappPhone ?? "" },
  });
  // Saving resets the form to the new values, which drops the draft too.
  useFormDraft(form, "profile", locked ? ["whatsappPhone"] : []);

  function onSubmit(values: UpdateProfileFormValues) {
    setServerError(null);
    startTransition(async () => {
      // A locked number is not this form's to send (the server would refuse a change anyway).
      const result = await updateProfile(locked ? { name: values.name } : values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Perfil actualizado");
      form.reset({ name: values.name.trim(), whatsappPhone: values.whatsappPhone?.trim() ?? "" });
      router.refresh();
    });
  }

  return (
    <>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
        <FieldGroup>
          <Controller
            control={form.control}
            name="name"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="profile-name">Nombre</FieldLabel>
                <Input
                  id="profile-name"
                  autoComplete="name"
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
                <FieldLabel htmlFor="profile-whatsapp">WhatsApp</FieldLabel>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="profile-whatsapp"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="271 123 4567"
                    {...field}
                    readOnly={locked}
                    disabled={locked}
                    aria-invalid={fieldState.invalid}
                  />
                  {phoneAccess.mode === "locked" && !phoneAccess.pendingRequest ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="shrink-0"
                      onClick={() => setRequestOpen(true)}
                    >
                      Solicitar cambio
                    </Button>
                  ) : null}
                </div>
                <FieldDescription>
                  {phoneAccess.mode === "free"
                    ? "Aquí te llega el aviso diario de seguimientos pendientes a las 8:00. Déjalo vacío para no recibirlo."
                    : phoneAccess.mode === "captureOnce"
                      ? "Aquí te llega el aviso diario de seguimientos pendientes a las 8:00. Solo lo capturas una vez: después, para cambiarlo, tendrás que enviar una solicitud."
                      : phoneAccess.pendingRequest
                        ? `Solicitaste cambiarlo a ${phoneAccess.pendingRequest.requestedPhone} el ${formatDateTime(phoneAccess.pendingRequest.createdAt)}; está pendiente de aprobación.`
                        : "Para cambiarlo envía una solicitud: la aprueba el gerente de tu sucursal, un supervisor o un administrador."}
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
          <Field>
            <FieldLabel htmlFor="profile-email">Correo electrónico</FieldLabel>
            <Input id="profile-email" value={user.email} readOnly disabled />
            <FieldDescription>
              Es tu identificador para iniciar sesión; solo un administrador puede cambiarlo.
            </FieldDescription>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="profile-role">Rol</FieldLabel>
              <Input id="profile-role" value={roleLabel} readOnly disabled />
            </Field>
            <Field>
              <FieldLabel htmlFor="profile-branch">Sucursal</FieldLabel>
              <Input id="profile-branch" value={branchName ?? "Todas"} readOnly disabled />
            </Field>
          </div>
        </FieldGroup>
        <FormError error={serverError} />
        <div>
          <SubmitButton pending={pending} dirty={form.formState.isDirty}>
            Guardar cambios
          </SubmitButton>
        </div>
      </form>
      {/* Outside the profile <form>: React bubbles the dialog's submit through the portal. */}
      {locked && user.whatsappPhone ? (
        <PhoneChangeRequestDialog
          open={requestOpen}
          onOpenChange={setRequestOpen}
          currentPhone={user.whatsappPhone}
          draftKey={PHONE_DRAFT}
        />
      ) : null}
    </>
  );
}
