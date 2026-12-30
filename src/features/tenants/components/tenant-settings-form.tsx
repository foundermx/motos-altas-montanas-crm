"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { FormError } from "@/components/shared/form-error";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS } from "@/features/follow-ups/services/follow-up-limits";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { ActionError } from "@/lib/actions/action-result";
import {
  PROSPECT_AUTO_DELETE_MONTHS_OPTIONS,
  PROSPECT_DELETE_AFTER_MONTHS_OPTIONS,
} from "@/features/prospects/services/prospect-retention";
import { ACTIVITY_RETENTION_MONTHS_OPTIONS } from "@/lib/audit/retention";
import { SESSION_IDLE_MINUTES_OPTIONS } from "@/lib/auth/session-idle";
import { useFormDraft } from "@/hooks/use-draft";
import { applyFieldErrors } from "@/lib/forms/apply-field-errors";
import { formatDate } from "@/lib/utils/format";

import { useTemperatureLabels } from "@/features/prospects/components/temperature-labels-provider";

import { previewRetention } from "../actions/preview-retention";
import { updateTenantSettings } from "../actions/update-tenant-settings";
import { tenantSettingsFormSchema, type TenantSettingsFormValues } from "../schemas/tenant-schema";

const TIMEZONES = [
  "America/Mexico_City",
  "America/Cancun",
  "America/Chihuahua",
  "America/Hermosillo",
  "America/Tijuana",
  "America/Monterrey",
  "America/Bogota",
  "America/Lima",
  "America/Santiago",
  "America/Argentina/Buenos_Aires",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/Madrid",
  "UTC",
];

const CURRENCIES: SelectOption[] = [
  { value: "MXN", label: "MXN — Peso mexicano" },
  { value: "USD", label: "USD — Dólar estadounidense" },
  { value: "COP", label: "COP — Peso colombiano" },
  { value: "PEN", label: "PEN — Sol peruano" },
  { value: "CLP", label: "CLP — Peso chileno" },
  { value: "ARS", label: "ARS — Peso argentino" },
  { value: "EUR", label: "EUR — Euro" },
];

const RETENTION_OPTIONS: SelectOption[] = ACTIVITY_RETENTION_MONTHS_OPTIONS.map((months) => ({
  value: String(months),
  label: `${months} meses`,
}));

const monthOptions = (options: readonly number[]): SelectOption[] =>
  options.map((months) => ({
    value: String(months),
    label: months === 1 ? "1 mes" : `${months} meses`,
  }));
const DELETE_AFTER_OPTIONS = monthOptions(PROSPECT_DELETE_AFTER_MONTHS_OPTIONS);
const AUTO_DELETE_OPTIONS = monthOptions(PROSPECT_AUTO_DELETE_MONTHS_OPTIONS);
const IDLE_OPTIONS: SelectOption[] = SESSION_IDLE_MINUTES_OPTIONS.map((m) => ({
  value: String(m),
  label: m === 60 ? "1 hora" : `${m} minutos`,
}));

const RESCHEDULE_DAYS_OPTIONS: SelectOption[] = FOLLOW_UP_RESCHEDULE_DAYS_OPTIONS.map((d) => ({
  value: String(d),
  label: d === 1 ? "1 día" : `${d} días`,
}));

type RetentionPreview = {
  prospects: number;
  prospectsAt: string;
  activities: number;
  activitiesAt: string;
};

type Props = {
  tenant: {
    name: string;
    slug: string;
    timezone: string;
    currency: string;
    activityRetentionMonths: number;
    prospectDeleteAfterMonths: number;
    prospectAutoDeleteMonths: number;
    sessionIdleMinutes: number;
    followUpRescheduleDays: number;
  };
};

export function TenantSettingsForm({ tenant }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);

  const timezones: SelectOption[] = (
    TIMEZONES.includes(tenant.timezone) ? TIMEZONES : [tenant.timezone, ...TIMEZONES]
  ).map((tz) => ({ value: tz, label: tz.replace(/_/g, " ") }));
  const currencies = CURRENCIES.some((c) => c.value === tenant.currency)
    ? CURRENCIES
    : [{ value: tenant.currency, label: tenant.currency }, ...CURRENCIES];

  const temperatureLabels = useTemperatureLabels();
  const form = useForm<TenantSettingsFormValues>({
    resolver: zodResolver(tenantSettingsFormSchema),
    defaultValues: {
      name: tenant.name,
      timezone: tenant.timezone,
      currency: tenant.currency,
      activityRetentionMonths: String(tenant.activityRetentionMonths),
      prospectDeleteAfterMonths: String(tenant.prospectDeleteAfterMonths),
      prospectAutoDeleteMonths: String(tenant.prospectAutoDeleteMonths),
      sessionIdleMinutes: String(tenant.sessionIdleMinutes),
      followUpRescheduleDays: String(tenant.followUpRescheduleDays),
    },
  });
  // Saving or "Descartar" resets the form, which drops the draft too.
  useFormDraft(form, "tenant-settings");

  const { dirtyFields } = form.formState;
  const changes = Object.keys(dirtyFields).length;
  const destructive =
    dirtyFields.prospectAutoDeleteMonths || dirtyFields.activityRetentionMonths || false;
  const [autoDelete, retention] = useWatch({
    control: form.control,
    name: ["prospectAutoDeleteMonths", "activityRetentionMonths"],
  });
  const [preview, setPreview] = useState<RetentionPreview | null>(null);
  /** Values waiting for the confirmation, when the change deletes something. */
  const [confirming, setConfirming] = useState<TenantSettingsFormValues | null>(null);

  useEffect(() => {
    if (!destructive) return;
    let stale = false;
    void previewRetention({
      prospectAutoDeleteMonths: autoDelete,
      activityRetentionMonths: retention,
    }).then((r) => {
      if (!stale) setPreview(r.status === "success" ? r.data : null);
    });
    return () => {
      stale = true;
    };
  }, [destructive, autoDelete, retention]);

  const leadsEffect = preview
    ? preview.prospects === 0
      ? `Con este cambio no se eliminaría ningún prospecto ${temperatureLabels.cold.label}.`
      : `Con este cambio se ${preview.prospects === 1 ? "eliminaría 1 prospecto" : `eliminarían ${preview.prospects} prospectos`} ${temperatureLabels.cold.label} el ${formatDate(preview.prospectsAt)}.`
    : "Calculando el efecto…";
  const logEffect = preview
    ? preview.activities === 0
      ? "Con este cambio no se borraría ningún registro de la bitácora."
      : `Con este cambio se ${preview.activities === 1 ? "borraría 1 registro" : `borrarían ${preview.activities} registros`} de la bitácora el ${formatDate(preview.activitiesAt)}.`
    : "Calculando el efecto…";

  function onSubmit(values: TenantSettingsFormValues) {
    if (destructive) setConfirming(values);
    else save(values);
  }

  function save(values: TenantSettingsFormValues) {
    setConfirming(null);
    setServerError(null);
    startTransition(async () => {
      const result = await updateTenantSettings(values);
      if (result.status === "error") {
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      toast.success("Configuración guardada");
      form.reset(values);
      router.refresh();
    });
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4 xl:grid-cols-2" noValidate>
      <Card>
        <CardHeader>
          <CardTitle>Organización</CardTitle>
          <CardDescription>
            Nombre, zona horaria y moneda usados en toda la aplicación.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="tenant-name">Nombre de la organización</FieldLabel>
                  <Input id="tenant-name" {...field} aria-invalid={fieldState.invalid} />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Field>
              <FieldLabel htmlFor="tenant-slug">Identificador</FieldLabel>
              <Input id="tenant-slug" value={tenant.slug} readOnly disabled className="font-mono" />
              <FieldDescription>
                Se usa internamente; no se puede cambiar desde aquí.
              </FieldDescription>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="timezone"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="tenant-tz">Zona horaria</FieldLabel>
                    <OptionSelect
                      id="tenant-tz"
                      value={field.value}
                      onChange={field.onChange}
                      options={timezones}
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="currency"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="tenant-currency">Moneda</FieldLabel>
                    <OptionSelect
                      id="tenant-currency"
                      value={field.value}
                      onChange={field.onChange}
                      options={currencies}
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Retención de datos</CardTitle>
          <CardDescription>
            Cuánto tiempo se conserva la actividad operativa en la bitácora y cuándo se eliminan los
            prospectos inactivos.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Controller
              control={form.control}
              name="activityRetentionMonths"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="tenant-retention">Retención de la bitácora</FieldLabel>
                  <OptionSelect
                    id="tenant-retention"
                    value={field.value}
                    onChange={field.onChange}
                    options={RETENTION_OPTIONS}
                    invalid={fieldState.invalid}
                  />
                  <FieldDescription>
                    Las interacciones y seguimientos registrados en la bitácora se eliminan después
                    de este tiempo. El historial de cambios de cada prospecto y las acciones
                    administrativas se conservan siempre.
                  </FieldDescription>
                  {dirtyFields.activityRetentionMonths ? <Effect>{logEffect}</Effect> : null}
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="prospectDeleteAfterMonths"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="tenant-prospect-delete">
                      Eliminar prospectos manualmente tras
                    </FieldLabel>
                    <OptionSelect
                      id="tenant-prospect-delete"
                      value={field.value}
                      onChange={field.onChange}
                      options={DELETE_AFTER_OPTIONS}
                      invalid={fieldState.invalid}
                    />
                    <FieldDescription>
                      Sin actividad. Antes de este plazo nadie puede eliminar el prospecto.
                    </FieldDescription>
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="prospectAutoDeleteMonths"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="tenant-prospect-auto">
                      Eliminación automática ({temperatureLabels.cold.label}) tras
                    </FieldLabel>
                    <OptionSelect
                      id="tenant-prospect-auto"
                      value={field.value}
                      onChange={field.onChange}
                      options={AUTO_DELETE_OPTIONS}
                      invalid={fieldState.invalid}
                    />
                    <FieldDescription>
                      Sin actividad. Solo se eliminan los {temperatureLabels.cold.label}; de{" "}
                      {temperatureLabels.warm.label} y {temperatureLabels.hot.label} se avisa al
                      vendedor y al gerente. Los convertidos (venta) nunca se eliminan.
                    </FieldDescription>
                    {dirtyFields.prospectAutoDeleteMonths ? <Effect>{leadsEffect}</Effect> : null}
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
            </div>
          </FieldGroup>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Sesión</CardTitle>
        </CardHeader>
        <CardContent>
          <Controller
            control={form.control}
            name="sessionIdleMinutes"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="tenant-idle">Cerrar sesión por inactividad tras</FieldLabel>
                <OptionSelect
                  id="tenant-idle"
                  value={field.value}
                  onChange={field.onChange}
                  options={IDLE_OPTIONS}
                  invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Protege las computadoras compartidas: sin actividad, la sesión se cierra sola.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Configuración avanzada</CardTitle>
        </CardHeader>
        <CardContent>
          <Controller
            control={form.control}
            name="followUpRescheduleDays"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="tenant-reschedule-days">
                  Reprogramar seguimientos vencidos hasta
                </FieldLabel>
                <OptionSelect
                  id="tenant-reschedule-days"
                  value={field.value}
                  onChange={field.onChange}
                  options={RESCHEDULE_DAYS_OPTIONS}
                  invalid={fieldState.invalid}
                />
                <FieldDescription>
                  Un vendedor con un seguimiento vencido solo puede completarlo escribiendo qué
                  pasó, o moverlo este máximo de días y con motivo. Cancelarlo o eliminarlo le toca
                  a un gerente.
                </FieldDescription>
                {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
              </Field>
            )}
          />
        </CardContent>
      </Card>
      <div className="xl:col-span-2">
        <FormError error={serverError} />
      </div>
      {changes > 0 ? (
        <div
          role="region"
          aria-label="Cambios sin guardar"
          className="bg-popover/85 sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3 shadow-lg backdrop-blur-xl md:bottom-4 xl:col-span-2"
        >
          <p className="font-medium" aria-live="polite">
            {changes === 1 ? "1 cambio sin guardar" : `${changes} cambios sin guardar`}
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => form.reset()} disabled={pending}>
              Descartar
            </Button>
            <SubmitButton pending={pending}>Guardar cambios</SubmitButton>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(o) => !o && setConfirming(null)}
        title="¿Guardar estos plazos?"
        description={[
          dirtyFields.prospectAutoDeleteMonths ? leadsEffect : null,
          dirtyFields.activityRetentionMonths ? logEffect : null,
          "Después seguirá pasando cada día con lo que cumpla el plazo.",
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel="Guardar"
        destructive={(preview?.prospects ?? 0) + (preview?.activities ?? 0) > 0}
        pending={pending}
        onConfirm={() => confirming && save(confirming)}
      />
    </form>
  );
}

/** What a setting would delete, next to it and before saving. */
function Effect({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg bg-(--tint) px-3 py-2 text-sm font-medium" aria-live="polite">
      {children}
    </p>
  );
}
