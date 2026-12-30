"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Handshake } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { DateInput } from "@/components/shared/date-input";
import { useRouter } from "@/components/layout/navigation-progress";
import { useFormDraft } from "@/hooks/use-draft";
import { FormError } from "@/components/shared/form-error";
import { OptionSelect, type SelectOption } from "@/components/shared/option-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { cn } from "@/lib/utils";
import { normalizePhone } from "@/lib/utils/phone";

import type {
  CreditStatus,
  LeadTemperature,
  PaymentInstrument,
  PaymentMethod,
} from "@/db/schema/prospects";

import {
  checkProspectDuplicates,
  type PhoneDuplicateStatus,
} from "../actions/check-prospect-duplicates";
import { createProspect } from "../actions/create-prospect";
import { updateProspect } from "../actions/update-prospect";
import {
  CREDIT_STATUS_LABELS,
  PAYMENT_INSTRUMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  TEMPERATURES,
} from "../prospect-labels";
import { prospectFormSchemaFor, type ProspectFormValues } from "../schemas/prospect-schema";
import { assigneeLabel, blockedAssigneeWarning } from "../services/assignee-rules";
import { allowsMultipleProducts } from "../services/product-lines";
import {
  creditApproved,
  effectiveTemperature,
  isBelowSuggestion,
  suggestTemperature,
  temperatureAfterCreditChange,
  temperatureHelp,
  temperatureRequiredFields,
  type TemperatureProfile,
} from "../services/temperature";
import { ProductLinesField } from "./product-lines-field";
import { useTemperatureLabels } from "./temperature-labels-provider";

const PAYMENT_OPTIONS: SelectOption[] = (Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map(
  (v) => ({ value: v, label: PAYMENT_METHOD_LABELS[v] }),
);
const INSTRUMENT_OPTIONS: SelectOption[] = (
  Object.keys(PAYMENT_INSTRUMENT_LABELS) as PaymentInstrument[]
).map((v) => ({ value: v, label: PAYMENT_INSTRUMENT_LABELS[v] }));
const CREDIT_OPTIONS: SelectOption[] = (Object.keys(CREDIT_STATUS_LABELS) as CreditStatus[]).map(
  (v) => ({ value: v, label: CREDIT_STATUS_LABELS[v] }),
);

export type AssigneeOption = {
  id: string;
  name: string;
  branchId: string | null;
  tenantWide: boolean;
  /** Overdue follow-ups that block them (only filled for whoever picks the seller). */
  overdue?: number;
};

export type ProspectFormOptions = {
  contactMethods: SelectOption[];
  sources: SelectOption[];
  financingCompanies: SelectOption[];
  stages: SelectOption[];
  /** Stages that cancel the lead (need a reason; never an initial stage). */
  cancelStageIds: string[];
  /** Sale stages: entering one needs the down payment and the forma de pago. */
  convertedStageIds: string[];
  /** Nuevo stages: leaving one needs a logged interaction. */
  newStageIds: string[];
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
  /** First interaction of a lead registered past Nuevo (create mode). */
  interactionTypes: SelectOption[];
  interactionOutcomes: SelectOption[];
};

export type ProspectFormInitial = Partial<ProspectFormValues> & {
  id?: string;
  /** Current motos that are no longer active (so the selects can still show them). */
  currentProducts?: SelectOption[];
};

type Props = {
  mode: "create" | "edit";
  options: ProspectFormOptions;
  initial?: ProspectFormInitial;
  currentUserId: string;
  /** Where what is being typed is kept until it is saved (see hooks/use-draft.tsx). */
  draftKey: string;
  onDone?: () => void;
  onCancel?: () => void;
};

function assigneeOptionsForBranch(assignees: AssigneeOption[], branchId: string): SelectOption[] {
  return assignees
    .filter((a) => a.tenantWide || a.branchId === branchId)
    .map((a) => ({ value: a.id, label: assigneeLabel(a) }));
}

/**
 * Create/edit prospect form (react-hook-form + Zod). In edit mode branch, assignee and stage are
 * managed through their dedicated actions (assign / transfer / change stage), not here.
 */
function temperatureProfile(v: ProspectFormValues): TemperatureProfile {
  return {
    email: v.email,
    productId: v.products[0]?.productId,
    expectedPurchaseDate: v.expectedPurchaseDate,
    paymentMethod: (v.paymentMethod || null) as PaymentMethod | null,
    financingCompanyId: v.financingCompanyId,
    creditStatus: (v.creditStatus || null) as CreditStatus | null,
    hasDownPayment: v.hasDownPayment,
  };
}

export function ProspectForm({
  mode,
  options,
  initial,
  currentUserId,
  draftKey,
  onDone,
  onCancel,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Its own transition: blurring a field to click "Crear prospecto" starts this check, and sharing
  // the submit's would disable the button between mousedown and click, losing the click.
  const [, startDuplicateCheck] = useTransition();
  const [serverError, setServerError] = useState<ActionError | null>(null);
  const temperatureLabels = useTemperatureLabels();
  /** Phone already registered (immediate check on blur; the server re-checks on save). */
  const [phoneDuplicate, setPhoneDuplicate] = useState<{
    label: string;
    status: PhoneDuplicateStatus;
  } | null>(null);
  /** An authorizer pressed «Llegamos a un acuerdo» for another seller's client. */
  const [phoneAgreed, setPhoneAgreed] = useState(false);
  /** Prospects with the same name: a warning the user may override. */
  const [nameMatches, setNameMatches] = useState<string[]>([]);
  const [nameConfirmed, setNameConfirmed] = useState(false);

  const initialBranch =
    initial?.branchId || options.pinnedBranch?.id || options.branches?.[0]?.value || "";
  // The server's create checks run here too, so every error shows on the first submit.
  const [resolver] = useState(() =>
    zodResolver(
      prospectFormSchemaFor({
        convertedStageIds: mode === "create" ? options.convertedStageIds : [],
        newStageIds: mode === "create" ? options.newStageIds : null,
        previousPurchaseDate: initial?.expectedPurchaseDate || null,
        requireAssignee: mode === "create" && !options.assigneeLocked,
        temperatureLabels,
      }),
    ),
  );
  const formRef = useRef<HTMLFormElement>(null);
  /** Bumped after each failed submit: the effect brings the first error into view. */
  const [errorTick, setErrorTick] = useState(0);
  useEffect(() => {
    if (errorTick === 0) return;
    // Next frame: the fields mark themselves invalid in a render after this one.
    const frame = requestAnimationFrame(() => {
      const first = formRef.current?.querySelector<HTMLElement>(
        '[data-invalid="true"], [role="alert"]',
      );
      first?.scrollIntoView({ behavior: "smooth", block: "center" });
      first
        ?.querySelector<HTMLElement>("input:not([disabled]), button:not([disabled]), textarea")
        ?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [errorTick]);

  const form = useForm<ProspectFormValues>({
    resolver,
    shouldFocusError: false,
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
      firstInteractionTypeId: "",
      firstInteractionOutcomeId: "",
      products: initial?.products?.length ? initial.products : [{ productId: "", quantity: "1" }],
      temperature: initial?.temperature ?? "cold",
      expectedPurchaseDate: initial?.expectedPurchaseDate ?? "",
      paymentMethod: initial?.paymentMethod ?? "",
      paymentInstrument: initial?.paymentInstrument ?? "",
      financingCompanyId: initial?.financingCompanyId ?? "",
      creditStatus: initial?.creditStatus ?? "",
      hasDownPayment: initial?.hasDownPayment ?? false,
      notes: initial?.notes ?? "",
    },
  });

  // What is being typed survives a refresh or an idle sign-out. Defaults win for what the actor
  // can't choose: their branch and, for a seller, themselves.
  const clearDraft = useFormDraft(form, draftKey, [
    ...(options.branches ? [] : (["branchId"] as const)),
    ...(options.assigneeLocked ? (["assignedUserId"] as const) : []),
  ]);

  const branchId = form.watch("branchId");
  const stageId = useWatch({ control: form.control, name: "stageId" });
  /** Registered past Nuevo: the alta asks for the first interaction (same rule as the server). */
  const firstContact = mode === "create" && !!stageId && !options.newStageIds.includes(stageId);
  const assigneeOptions = assigneeOptionsForBranch(options.assignees, branchId ?? "");
  const paymentMethod = form.watch("paymentMethod");
  const temperature = form.watch("temperature");
  const watched = form.watch();
  const profile = temperatureProfile(watched);
  /** Approved credit ⇒ at least Tibio, whatever the seller picks (the server applies it too). */
  const approved = creditApproved(profile);
  const effective = effectiveTemperature(temperature, profile);
  const suggested = effectiveTemperature(suggestTemperature(profile), profile);
  /** Fields the chosen temperature requires (marked with *, same rules as the validation). */
  const required = temperatureRequiredFields(effective, profile);

  /** A cleared error on the moto lines stays until they are validated again. */
  function revalidateProducts() {
    if (form.getFieldState("products").invalid) void form.trigger("products");
  }

  /** A new level re-checks what it asks for, so the old level's errors go away ("Usar Tibio"). */
  function pickTemperature(t: LeadTemperature) {
    form.setValue("temperature", t, { shouldValidate: true });
    if (form.formState.isSubmitted) void form.trigger();
  }

  /** Approving the credit lifts a Frío lead to Tibio; losing it lowers what it no longer supports. */
  function syncTemperatureWithCredit() {
    const current = temperatureProfile(form.getValues());
    const next = temperatureAfterCreditChange(form.getValues("temperature"), current);
    if (!next) return;
    pickTemperature(next);
    toast.info(
      `${creditApproved(current) ? "Crédito aprobado" : "El crédito ya no está aprobado"}: el prospecto cambió automáticamente a ${temperatureLabels[next].label}`,
    );
  }
  const inactiveCurrent = (initial?.currentProducts ?? []).filter(
    (c) => !options.products.some((p) => p.value === c.value),
  );
  const productOptions = [...inactiveCurrent, ...options.products];

  function checkDuplicates() {
    const { phone, firstName, lastName } = form.getValues();
    if (!phone && !firstName) return;
    startDuplicateCheck(async () => {
      const result = await checkProspectDuplicates({
        phone,
        firstName,
        lastName,
        excludeId: initial?.id,
        assignedUserId: form.getValues("assignedUserId") || undefined,
      });
      if (result.status !== "success") return;
      // Editing without touching the phone: legacy or agreed duplicates stay editable.
      const phoneKept =
        mode === "edit" && normalizePhone(phone) === normalizePhone(initial?.phone ?? "");
      const nextPhone =
        result.data.phone && result.data.phoneStatus && !phoneKept
          ? { label: result.data.phone, status: result.data.phoneStatus }
          : null;
      setPhoneDuplicate((prev) => {
        if (prev?.label !== nextPhone?.label || prev?.status !== nextPhone?.status) {
          setPhoneAgreed(false);
        }
        return nextPhone;
      });
      // In edit mode the current name is not a "new" duplicate unless it was renamed.
      const renamed =
        mode === "create" ||
        `${firstName} ${lastName}`.trim().toLowerCase() !==
          `${initial?.firstName ?? ""} ${initial?.lastName ?? ""}`.trim().toLowerCase();
      const next = renamed ? result.data.name : [];
      setNameMatches((prev) => {
        if (prev.join("|") !== next.join("|")) setNameConfirmed(false);
        return next;
      });
    });
  }

  function onSubmit(values: ProspectFormValues) {
    setServerError(null);
    startTransition(async () => {
      const payload = { ...values, confirmDuplicateName: nameConfirmed };
      const result =
        mode === "edit" && initial?.id
          ? await updateProspect({ ...payload, id: initial.id })
          : await createProspect({ ...payload, confirmPhoneAgreement: phoneAgreed });
      if (result.status === "error") {
        setErrorTick((t) => t + 1);
        if (result.error.code === "CONFLICT" && result.error.fieldErrors?.firstName) {
          // Same-name warning: show the matches and let the user confirm.
          setNameMatches(result.error.fieldErrors.firstName);
          return;
        }
        if (result.error.code === "CONFLICT" && result.error.fieldErrors?.phone) {
          // Another seller's client and the actor may agree: the check shows the button.
          checkDuplicates();
          return;
        }
        // Blocked: the managers were just told; the check now reads "pending".
        if (result.error.fieldErrors?.phone) checkDuplicates();
        applyFieldErrors(form.setError, result.error);
        if (!result.error.fieldErrors || Object.keys(result.error.fieldErrors).length === 0) {
          setServerError(result.error);
        }
        return;
      }
      clearDraft();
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
    <form
      ref={formRef}
      onSubmit={form.handleSubmit(onSubmit, () => setErrorTick((t) => t + 1))}
      className={mode === "create" ? "form-cards" : "flex flex-col gap-6"}
      noValidate
    >
      <p className="text-muted-foreground text-sm">
        Los campos con <span className="text-destructive">*</span> son obligatorios.
      </p>
      <FieldSet data-pair={mode === "create" ? "" : undefined}>
        <FieldLegend>Contacto</FieldLegend>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="firstName"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-first" data-required>
                    Nombre
                  </FieldLabel>
                  <Input
                    id="p-first"
                    {...field}
                    autoFocus
                    aria-invalid={fieldState.invalid}
                    onBlur={() => {
                      field.onBlur();
                      checkDuplicates();
                    }}
                  />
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
                  <Input
                    id="p-last"
                    {...field}
                    aria-invalid={fieldState.invalid}
                    onBlur={() => {
                      field.onBlur();
                      checkDuplicates();
                    }}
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
                  <FieldLabel htmlFor="p-phone" data-required>
                    Teléfono
                  </FieldLabel>
                  <Input
                    id="p-phone"
                    {...field}
                    inputMode="tel"
                    aria-invalid={
                      fieldState.invalid ||
                      (Boolean(phoneDuplicate) &&
                        phoneDuplicate?.status !== "approved" &&
                        !(phoneDuplicate?.status === "can_agree" && phoneAgreed))
                    }
                    onBlur={() => {
                      field.onBlur();
                      checkDuplicates();
                    }}
                  />
                  {fieldState.error ? (
                    <FieldError>{fieldState.error.message}</FieldError>
                  ) : phoneDuplicate ? (
                    <PhoneDuplicateNotice duplicate={phoneDuplicate} agreed={phoneAgreed} />
                  ) : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="email"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel htmlFor="p-email" data-required={required.has("email") || undefined}>
                    Correo
                  </FieldLabel>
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
                  <FieldLabel htmlFor="p-source" data-required>
                    ¿Cómo llegó?
                  </FieldLabel>
                  <OptionSelect
                    id="p-source"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    options={options.sources}
                    placeholder="Piso, Facebook…"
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
        <FieldSet data-pair="">
          <FieldLegend>Asignación</FieldLegend>
          <FieldGroup>
            <div className="grid gap-4 @xl/field-group:grid-cols-3">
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
                    <FieldLabel htmlFor="p-assignee" data-required>
                      Vendedor responsable
                    </FieldLabel>
                    <OptionSelect
                      id="p-assignee"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={assigneeOptions}
                      placeholder="Selecciona vendedor"
                      disabled={options.assigneeLocked}
                      invalid={fieldState.invalid}
                    />
                    {blockedAssigneeWarning(options.assignees.find((a) => a.id === field.value)) ? (
                      <FieldDescription className="text-foreground font-medium">
                        {blockedAssigneeWarning(
                          options.assignees.find((a) => a.id === field.value),
                        )}
                      </FieldDescription>
                    ) : null}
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
                      options={options.stages.filter(
                        (s) => !options.cancelStageIds.includes(s.value),
                      )}
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
            </div>
            {firstContact ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  control={form.control}
                  name="firstInteractionTypeId"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="p-first-type" data-required>
                        Tipo de la primera interacción
                      </FieldLabel>
                      <OptionSelect
                        id="p-first-type"
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        options={options.interactionTypes}
                        placeholder="Llamada, mensaje, visita…"
                        invalid={fieldState.invalid}
                      />
                      {fieldState.error ? (
                        <FieldError>{fieldState.error.message}</FieldError>
                      ) : null}
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="firstInteractionOutcomeId"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel htmlFor="p-first-outcome" data-required>
                        Resultado de la primera interacción
                      </FieldLabel>
                      <OptionSelect
                        id="p-first-outcome"
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        options={options.interactionOutcomes}
                        placeholder="Selecciona el resultado"
                        invalid={fieldState.invalid}
                      />
                      {fieldState.error ? (
                        <FieldError>{fieldState.error.message}</FieldError>
                      ) : null}
                    </Field>
                  )}
                />
                <FieldDescription className="sm:col-span-2">
                  No inicia en Nuevo: registra cómo fue el primer contacto. Se guarda como
                  interacción y cuenta como último contacto.
                </FieldDescription>
              </div>
            ) : null}
          </FieldGroup>
        </FieldSet>
      ) : null}

      {phoneDuplicate?.status === "can_agree" && !phoneAgreed ? (
        <Alert>
          <AlertTitle>Este cliente ya lo atiende otro vendedor</AlertTitle>
          <AlertDescription>
            <p>{phoneDuplicate.label}</p>
            <p>Si ya lo hablaron, puedes registrarlo. El lead original no cambia.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-1"
              onClick={() => setPhoneAgreed(true)}
            >
              <Handshake />
              Llegamos a un acuerdo
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {nameMatches.length > 0 && !nameConfirmed ? (
        <Alert>
          <AlertTitle>Ya hay prospectos con el mismo nombre</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {nameMatches.map((m) => (
                <li key={m}>{m.replace(/^Mismo nombre: /, "")}</li>
              ))}
            </ul>
            <p>Si es otra persona (homónimo), puedes continuar.</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-1"
              onClick={() => setNameConfirmed(true)}
            >
              Es otra persona, continuar
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      <FieldSet>
        <FieldLegend>Interés y perfil</FieldLegend>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <ProductLinesField
              control={form.control}
              errors={form.formState.errors}
              options={productOptions}
              allowMultiple={allowsMultipleProducts(
                (paymentMethod || null) as PaymentMethod | null,
              )}
              onLinesChange={revalidateProducts}
            />
            <Controller
              control={form.control}
              name="expectedPurchaseDate"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel
                    htmlFor="p-purchase"
                    data-required={required.has("expectedPurchaseDate") || undefined}
                  >
                    Fecha estimada de compra
                  </FieldLabel>
                  <DateInput
                    id="p-purchase"

                    {...field}
                    value={field.value ?? ""}
                    aria-invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="paymentMethod"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid}>
                  <FieldLabel
                    htmlFor="p-payment"
                    data-required={required.has("paymentMethod") || undefined}
                  >
                    Método de pago
                  </FieldLabel>
                  <OptionSelect
                    id="p-payment"
                    value={field.value ?? ""}
                    onChange={(value) => {
                      field.onChange(value);
                      syncTemperatureWithCredit();
                      revalidateProducts();
                    }}
                    options={PAYMENT_OPTIONS}
                    emptyLabel="Sin definir"
                    invalid={fieldState.invalid}
                  />
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </Field>
              )}
            />
            {paymentMethod === "financed" ? (
              <Field>
                <FieldLabel htmlFor="p-instrument">Forma de pago</FieldLabel>
                <Input id="p-instrument" value={PAYMENT_INSTRUMENT_LABELS.card} readOnly disabled />
                <FieldDescription>El financiamiento se paga solo con tarjeta.</FieldDescription>
              </Field>
            ) : paymentMethod === "cash" ? (
              <Controller
                control={form.control}
                name="paymentInstrument"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <FieldLabel htmlFor="p-instrument" data-required>
                      Forma de pago
                    </FieldLabel>
                    <OptionSelect
                      id="p-instrument"
                      value={field.value ?? ""}
                      onChange={field.onChange}
                      options={INSTRUMENT_OPTIONS}
                      emptyLabel="Sin definir"
                      invalid={fieldState.invalid}
                    />
                    {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                  </Field>
                )}
              />
            ) : null}
            <Controller
              control={form.control}
              name="hasDownPayment"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2 self-end pb-2">
                  <Field orientation="horizontal" data-invalid={fieldState.invalid}>
                    <Checkbox
                      id="p-down"
                      checked={Boolean(field.value)}
                      onCheckedChange={(v) => field.onChange(v === true)}
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldLabel htmlFor="p-down">Enganche / apartado realizado</FieldLabel>
                  </Field>
                  {fieldState.error ? <FieldError>{fieldState.error.message}</FieldError> : null}
                </div>
              )}
            />
            {paymentMethod === "financed" ? (
              <>
                <Controller
                  control={form.control}
                  name="financingCompanyId"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel
                        htmlFor="p-financing"
                        data-required={required.has("financingCompanyId") || undefined}
                      >
                        Financiera
                      </FieldLabel>
                      <OptionSelect
                        id="p-financing"
                        value={field.value ?? ""}
                        onChange={field.onChange}
                        options={options.financingCompanies}
                        emptyLabel="Sin definir"
                        invalid={fieldState.invalid}
                      />
                      {options.financingCompanies.length === 0 ? (
                        <FieldDescription>Aún no hay financieras en Catálogos.</FieldDescription>
                      ) : null}
                      {fieldState.error ? (
                        <FieldError>{fieldState.error.message}</FieldError>
                      ) : null}
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="creditStatus"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <FieldLabel
                        htmlFor="p-credit"
                        data-required={required.has("creditStatus") || undefined}
                      >
                        Estatus del crédito
                      </FieldLabel>
                      <OptionSelect
                        id="p-credit"
                        value={field.value ?? ""}
                        onChange={(value) => {
                          field.onChange(value);
                          syncTemperatureWithCredit();
                        }}
                        options={CREDIT_OPTIONS}
                        emptyLabel="Sin definir"
                        invalid={fieldState.invalid}
                      />
                      {fieldState.error ? (
                        <FieldError>{fieldState.error.message}</FieldError>
                      ) : null}
                    </Field>
                  )}
                />
              </>
            ) : null}
          </div>

          <Controller
            control={form.control}
            name="temperature"
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel>Temperatura</FieldLabel>
                <div className="flex flex-wrap items-center gap-2" role="radiogroup">
                  {TEMPERATURES.map((t: LeadTemperature) => {
                    const selected = effectiveTemperature(field.value, profile) === t;
                    return (
                      <Button
                        key={t}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        variant="outline"
                        className={cn(
                          selected && "border-primary/60 bg-(--tint) hover:bg-(--tint)",
                        )}
                        disabled={approved && t === "cold"}
                        onClick={() => pickTemperature(t)}
                      >
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: temperatureLabels[t].color }}
                          aria-hidden
                        />
                        {temperatureLabels[t].label}
                      </Button>
                    );
                  })}
                  {suggested !== effective ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => pickTemperature(suggested)}
                    >
                      Usar {temperatureLabels[suggested].label}
                    </Button>
                  ) : null}
                </div>
                {isBelowSuggestion(effective, suggested) ? (
                  <FieldDescription className="text-foreground font-medium">
                    Los datos ya cumplen {temperatureLabels[suggested].label}; se guardará como{" "}
                    {temperatureLabels[effective].label} si no la cambias.
                  </FieldDescription>
                ) : null}
                {approved ? (
                  <FieldDescription className="text-foreground font-medium">
                    Con el crédito aprobado el prospecto es al menos {temperatureLabels.warm.label};{" "}
                    {temperatureLabels.hot.label} pide además el enganche o apartado.
                  </FieldDescription>
                ) : null}
                <FieldDescription>{temperatureHelp(temperatureLabels)}</FieldDescription>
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

      {/* Always in reach: the form is several screens long on a phone. */}
      <div
        className={cn(
          "sticky bottom-0 z-10 flex justify-end gap-2 border-t py-3",
          mode === "create" ? "-mx-4 -mb-4 bg-(--panel) px-4" : "bg-popover -mx-6 -mb-6 px-6",
        )}
      >
        <Button
          type="button"
          variant="outline"
          onClick={
            onCancel ??
            (() => {
              clearDraft();
              router.push("/prospects");
            })
          }
          disabled={pending}
        >
          Cancelar
        </Button>
        <SubmitButton
          pending={pending}
          disabled={
            (nameMatches.length > 0 && !nameConfirmed) ||
            (phoneDuplicate?.status === "can_agree" && !phoneAgreed)
          }
        >
          {mode === "edit" ? "Guardar cambios" : "Crear prospecto"}
        </SubmitButton>
      </div>
    </form>
  );
}

/** What a repeated phone means, under the field (see `PhoneDuplicateStatus`). */
function PhoneDuplicateNotice({
  duplicate,
  agreed,
}: {
  duplicate: { label: string; status: PhoneDuplicateStatus };
  agreed: boolean;
}) {
  const { label, status } = duplicate;
  if (status === "approved") {
    return (
      <FieldDescription className="text-foreground font-medium">
        Los gerentes llegaron a un acuerdo: ya puedes registrar este cliente.
      </FieldDescription>
    );
  }
  if (status === "can_agree" && agreed) {
    return (
      <FieldDescription className="text-foreground font-medium">
        Se registrará por acuerdo ({label}).
      </FieldDescription>
    );
  }
  if (status === "taken") return <FieldError>Este teléfono ya está registrado: {label}</FieldError>;
  if (status === "can_agree") {
    return <FieldError>Este cliente ya lo atiende otro vendedor: {label}</FieldError>;
  }
  return (
    <FieldError>
      Este cliente ya lo atiende otro vendedor ({label}).{" "}
      {status === "pending"
        ? "Ya avisamos a los gerentes; podrás registrarlo cuando lleguen a un acuerdo."
        : "Al guardar avisaremos a los gerentes para que lleguen a un acuerdo."}
    </FieldError>
  );
}
