"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { DateInput } from "@/components/shared/date-input";
import { useDraftField } from "@/hooks/use-draft";
import { dateTimeLocalToIso, toDateTimeLocalValue } from "@/components/shared/datetime-local";
import { SubmitButton } from "@/components/shared/submit-button";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { completeFollowUp } from "@/features/follow-ups/actions/complete-follow-up";
import {
  closedLeadFollowUpMessage,
  defaultFollowUpDueAt,
  MIN_COMPLETION_NOTE_LENGTH,
} from "@/features/follow-ups/services/follow-up-limits";
import {
  CANCELLED_CATEGORY,
  LOST_REASON_TOO_SHORT,
  MIN_LOST_REASON_LENGTH,
} from "@/features/prospects/services/cancel-rules";
import { NEW_CATEGORY, outcomeStageOffer } from "@/features/prospects/services/stage-history-rules";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/lib/utils/format";

import { createInteraction } from "../actions/create-interaction";
import { interactionRangeMessage, isNotFarFuture } from "../schemas/interaction-schema";
import { useContactCatalog } from "./contact-catalog-context";
import { interactionTypeIcon } from "./interaction-type-icon";

type Next = "none" | "tomorrow" | "in3" | "pick";
const NEXT_OPTIONS: { value: Next; label: string }[] = [
  { value: "tomorrow", label: "Mañana 10:00" },
  { value: "in3", label: "En 3 días" },
  { value: "pick", label: "Elegir fecha" },
  { value: "none", label: "Sin seguimiento" },
];
/** First answer to "¿Contactó?"; the other ones are the outcomes without contact. */
const CONTACTED = "contacted";

type Props = {
  /** Lead's current stage. `null`: the actor only sees the task, not the lead (just the note). */
  stageId: string | null;
  /** Same key as the dialog's `useDraftDialog`: what was typed survives a refresh. */
  draftKey: string;
  onDone: () => void;
  /** Type to start with, e.g. the call type after tapping "Llamar" (a follow-up's own type wins). */
  defaultTypeId?: string;
} & (
  | { prospectId: string; /** ISO: start of the alta day. */ earliestAt: string; followUp?: never }
  | {
      followUp: { id: string; title: string; typeId: string | null };
      prospectId?: never;
      earliestAt?: never;
    }
);

/**
 * The one form for a contact with a lead: logs an interaction, or completes a follow-up (same
 * fields, the note is required), and schedules the next step in the same save.
 */
export function ContactForm(props: Props) {
  const { stageId, draftKey, onDone, followUp, defaultTypeId } = props;
  const router = useRouter();
  const { types, outcomes, stages, timeZone } = useContactCatalog();
  const [pending, startTransition] = useTransition();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [typeId, setTypeId] = useDraftField(
    draftKey,
    "typeId",
    followUp?.typeId ?? defaultTypeId ?? (types.length === 1 ? (types[0]?.id ?? "") : ""),
  );
  const [outcomeId, setOutcomeId] = useDraftField(draftKey, "outcomeId", "");
  /** "Mover a <etapa>" starts checked whenever the chosen outcome offers a stage. */
  const [moveStage, setMoveStage] = useDraftField(draftKey, "moveStage", true);
  const [lostReason, setLostReason] = useDraftField(draftKey, "lostReason", "");
  const [notes, setNotes] = useDraftField(draftKey, "notes", "");
  /** `null` = now; a past date only when asked for. */
  const [occurredAt, setOccurredAt] = useDraftField<string | null>(draftKey, "occurredAt", null);
  const [next, setNext] = useDraftField<Next>(draftKey, "next", "none");
  const [defaultDueAt] = useState(() =>
    toDateTimeLocalValue(defaultFollowUpDueAt(new Date(), timeZone)),
  );
  const [nextDueAt, setNextDueAt] = useDraftField(draftKey, "nextDueAt", defaultDueAt);
  const [nextTitle, setNextTitle] = useDraftField(
    draftKey,
    "nextTitle",
    followUp?.title ?? "Dar seguimiento",
  );
  const [minNextDueAt] = useState(() => toDateTimeLocalValue(new Date()));

  const stageOf = (id: string | null) => stages.find((s) => s.id === id);
  const noContact = outcomes.filter((o) => stageOf(o.stageId)?.category === NEW_CATEGORY);
  const withContact = outcomes.filter((o) => !noContact.includes(o));
  // A catalog without "no contact" outcomes has nothing to ask first: one list of results.
  const twoSteps = noContact.length > 0;
  const contacted = withContact.some((o) => o.id === outcomeId);

  const current = stageOf(stageId);
  const outcome = outcomes.find((o) => o.id === outcomeId);
  const offer = current ? outcomeStageOffer(current, stageOf(outcome?.stageId ?? null)) : null;
  const moveTo = offer && moveStage ? offer : null;
  const cancels = moveTo?.category === CANCELLED_CATEGORY;
  const canSchedule =
    stageId !== null && !cancels && !(current && closedLeadFollowUpMessage(current));

  function pickOutcome(id: string) {
    setOutcomeId(id);
    setMoveStage(true);
  }

  function nextFollowUp() {
    if (!canSchedule || next === "none") return null;
    const dueAt =
      next === "pick"
        ? dateTimeLocalToIso(nextDueAt)
        : defaultFollowUpDueAt(new Date(), timeZone, next === "in3" ? 3 : 1).toISOString();
    return { title: nextTitle, dueAt };
  }

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (stageId !== null && !typeId) e.typeId = "Elige el tipo de interacción";
    if (cancels && lostReason.trim().length < MIN_LOST_REASON_LENGTH) {
      e.lostReason = LOST_REASON_TOO_SHORT;
    }
    if (followUp && notes.trim().length < MIN_COMPLETION_NOTE_LENGTH) {
      e.notes = `Escribe qué pasó (mínimo ${MIN_COMPLETION_NOTE_LENGTH} caracteres)`;
    }
    if (canSchedule && next !== "none" && !nextTitle.trim()) e.title = "Escribe qué hay que hacer";
    if (canSchedule && next === "pick" && !dateTimeLocalToIso(nextDueAt)) {
      e.nextDueAt = "Elige la fecha y hora";
    }
    if (occurredAt !== null && !followUp) {
      const at = new Date(dateTimeLocalToIso(occurredAt));
      if (Number.isNaN(at.getTime())) e.occurredAt = "Elige la fecha y hora";
      else if (!isNotFarFuture(at)) e.occurredAt = "La fecha no puede estar en el futuro";
      else if (at < new Date(props.earliestAt!)) {
        e.occurredAt = interactionRangeMessage(new Date(props.earliestAt!), timeZone);
      }
    }
    return e;
  }

  function submit() {
    const invalid = validate();
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) return;
    const contact = {
      outcomeId,
      stageId: moveTo?.id ?? "",
      lostReason: cancels ? lostReason.trim() : "",
      nextFollowUp: nextFollowUp(),
      notes: notes.trim(),
    };
    startTransition(async () => {
      const result = followUp
        ? await completeFollowUp({ id: followUp.id, typeId: typeId || undefined, ...contact })
        : await createInteraction({
            prospectId: props.prospectId,
            typeId,
            occurredAt:
              occurredAt === null ? new Date().toISOString() : dateTimeLocalToIso(occurredAt),
            ...contact,
          });
      if (result.status === "error") {
        const fields = Object.entries(result.error.fieldErrors ?? {});
        setErrors(
          fields.length > 0
            ? Object.fromEntries(fields.map(([k, v]) => [k, v[0] ?? result.error.message]))
            : { form: result.error.message },
        );
        return;
      }
      toast.success(
        [
          followUp ? "Seguimiento completado" : "Interacción registrada",
          moveTo ? `Etapa: ${moveTo.name}` : null,
          contact.nextFollowUp
            ? `Próximo paso: ${formatDateTime(contact.nextFollowUp.dueAt)}`
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
      );
      onDone();
      router.refresh();
    });
  }

  const known = ["typeId", "lostReason", "notes", "title", "nextDueAt", "occurredAt"];
  const otherError = Object.entries(errors).find(([k]) => !known.includes(k))?.[1];

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      // Any answer clears the messages: they come back on the next try if they still apply.
      onChange={() => setErrors({})}
      noValidate
      className="flex min-w-0 flex-col gap-5"
    >
      <FieldGroup>
        {stageId !== null ? (
          <>
            <Choice
              label="Tipo"
              required
              value={typeId}
              onChange={(v) => {
                setTypeId(v);
                setErrors({});
              }}
              fill
              error={errors.typeId}
              options={types.map((t) => {
                const Icon = interactionTypeIcon(t.label);
                return { value: t.id, label: t.label, icon: <Icon className="size-4" /> };
              })}
            />
            {twoSteps ? (
              <Choice
                label="¿Contactó?"
                value={contacted ? CONTACTED : outcomeId}
                onChange={(v) => pickOutcome(v === CONTACTED ? (withContact[0]?.id ?? "") : v)}
                options={[
                  ...(withContact.length > 0 ? [{ value: CONTACTED, label: "Sí" }] : []),
                  ...noContact.map((o) => ({ value: o.id, label: o.label })),
                ]}
              />
            ) : null}
            {!twoSteps || contacted ? (
              <Choice
                label={twoSteps ? "¿Cómo quedó?" : "Resultado"}
                value={outcomeId}
                onChange={pickOutcome}
                options={withContact.map((o) => ({ value: o.id, label: o.label }))}
              />
            ) : null}
            {offer ? (
              <Field orientation="horizontal">
                <Checkbox
                  id="contact-move-stage"
                  checked={moveStage}
                  onCheckedChange={(v) => setMoveStage(v === true)}
                />
                <FieldLabel htmlFor="contact-move-stage">Mover a {offer.name}</FieldLabel>
              </Field>
            ) : null}
            {cancels ? (
              <Field data-invalid={Boolean(errors.lostReason)}>
                <FieldLabel htmlFor="contact-lost-reason" data-required>
                  Motivo de la cancelación
                </FieldLabel>
                <Textarea
                  id="contact-lost-reason"
                  rows={2}
                  maxLength={1000}
                  value={lostReason}
                  onChange={(e) => setLostReason(e.target.value)}
                  placeholder="Ej. ya compró en otra agencia; no le interesa por el precio…"
                  aria-invalid={Boolean(errors.lostReason)}
                />
                <FieldDescription>
                  Mínimo {MIN_LOST_REASON_LENGTH} caracteres; lo revisan gerentes y supervisores.
                </FieldDescription>
                {errors.lostReason ? <FieldError>{errors.lostReason}</FieldError> : null}
              </Field>
            ) : null}
          </>
        ) : null}

        <Field data-invalid={Boolean(errors.notes)}>
          <FieldLabel htmlFor="contact-notes" data-required={followUp ? "" : undefined}>
            {followUp ? "Qué pasó" : "Notas"}
          </FieldLabel>
          <Textarea
            id="contact-notes"
            rows={2}
            maxLength={2000}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="¿Qué se habló?"
            aria-invalid={Boolean(errors.notes)}
          />
          {followUp ? (
            <FieldDescription aria-live="polite">
              {notes.trim().length >= MIN_COMPLETION_NOTE_LENGTH
                ? "Listo."
                : `Escribe al menos ${MIN_COMPLETION_NOTE_LENGTH} caracteres (llevas ${notes.trim().length}).`}
            </FieldDescription>
          ) : null}
          {errors.notes ? <FieldError>{errors.notes}</FieldError> : null}
        </Field>

        {canSchedule ? (
          <div className="bg-muted/60 flex flex-col gap-4 rounded-2xl p-4">
            <Choice
              label="Próximo paso"
              value={next}
              onChange={(v) => setNext(v as Next)}
              options={NEXT_OPTIONS}
            />
            {next === "pick" ? (
              <Field data-invalid={Boolean(errors.nextDueAt)}>
                <FieldLabel htmlFor="contact-next-due" data-required>
                  Fecha del seguimiento
                </FieldLabel>
                <DateInput
                  id="contact-next-due"
                  type="datetime-local"
                  min={minNextDueAt}
                  value={nextDueAt}
                  onChange={(e) => setNextDueAt(e.target.value)}
                  aria-invalid={Boolean(errors.nextDueAt)}
                />
              </Field>
            ) : null}
            {next !== "none" ? (
              <Field data-invalid={Boolean(errors.title)}>
                <FieldLabel htmlFor="contact-next-title" data-required>
                  Qué hay que hacer
                </FieldLabel>
                <Input
                  id="contact-next-title"
                  maxLength={160}
                  value={nextTitle}
                  onChange={(e) => setNextTitle(e.target.value)}
                  aria-invalid={Boolean(errors.title)}
                />
                {errors.title ? <FieldError>{errors.title}</FieldError> : null}
              </Field>
            ) : null}
            {errors.nextDueAt ? <FieldError>{errors.nextDueAt}</FieldError> : null}
          </div>
        ) : null}

        {followUp ? null : occurredAt === null ? (
          <p className="text-muted-foreground text-sm">
            Se registra con la hora de ahora.{" "}
            <button
              type="button"
              className="text-foreground min-h-11 underline underline-offset-4 md:min-h-0"
              onClick={() => setOccurredAt(toDateTimeLocalValue(new Date()))}
            >
              Cambiar fecha
            </button>
          </p>
        ) : (
          <Field data-invalid={Boolean(errors.occurredAt)}>
            <FieldLabel htmlFor="contact-occurred-at" data-required>
              Fecha y hora
            </FieldLabel>
            <DateInput
              id="contact-occurred-at"
              type="datetime-local"
              min={toDateTimeLocalValue(new Date(props.earliestAt!))}
              value={occurredAt}
              onChange={(e) => setOccurredAt(e.target.value)}
              aria-invalid={Boolean(errors.occurredAt)}
            />
            {errors.occurredAt ? <FieldError>{errors.occurredAt}</FieldError> : null}
          </Field>
        )}
        {otherError ? <FieldError>{otherError}</FieldError> : null}
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onDone}>
          Cancelar
        </Button>
        <SubmitButton pending={pending}>{followUp ? "Completar" : "Registrar"}</SubmitButton>
      </DialogFooter>
    </form>
  );
}

/** One question answered with big buttons instead of a select: one tap, every option in view. */
function Choice({
  label,
  required = false,
  value,
  onChange,
  options,
  error,
  fill = false,
}: {
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; icon?: ReactNode }[];
  error?: string;
  /** Share the row (few short options). */
  fill?: boolean;
}) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldTitle data-required={required ? "" : undefined}>{label}</FieldTitle>
      <ToggleGroup
        type="single"
        variant="outline"
        spacing={2}
        className="w-full flex-wrap"
        aria-label={label}
        value={value}
        onValueChange={(v) => {
          if (v) onChange(v);
        }}
      >
        {options.map((o) => (
          <ToggleGroupItem
            key={o.value}
            value={o.value}
            className={cn(
              "data-[state=on]:border-primary/60 h-11 rounded-full px-4 data-[state=on]:bg-(--tint)",
              fill && "flex-1 px-2",
            )}
          >
            {o.icon}
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}
