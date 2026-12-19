import { z } from "zod";

import { contactFields } from "@/features/interactions/schemas/interaction-schema";
import {
  dateSchema,
  optionalTrimmed,
  requiredTrimmed,
  userIdSchema,
  uuidSchema,
} from "@/lib/validation/common";

import { MIN_COMPLETION_NOTE_LENGTH, MIN_OVERDUE_NOTE_LENGTH } from "../services/follow-up-limits";

/** Optional uuid coming from a form ("" → null). */
const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

/** Optional user id coming from a form ("" → null). */
const optionalUserId = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(userIdSchema.nullable())
  .nullable()
  .optional();

const dueAtSchema = dateSchema;

export const createFollowUpSchema = z.object({
  prospectId: uuidSchema,
  title: requiredTrimmed(160, "Título"),
  typeId: optionalUuid,
  dueAt: dueAtSchema,
  /** Null/absent → prospect's assignee, else the actor. Always validated with `assertAssignable`. */
  assignedUserId: optionalUserId,
  notes: optionalTrimmed(2000),
});
export type CreateFollowUpInput = z.infer<typeof createFollowUpSchema>;

/** Edit / reschedule: only the provided fields change (undefined = untouched). */
export const updateFollowUpSchema = z
  .object({
    id: uuidSchema,
    title: requiredTrimmed(160, "Título").optional(),
    typeId: optionalUuid,
    dueAt: dueAtSchema.optional(),
    assignedUserId: optionalUserId,
    notes: optionalTrimmed(2000),
    /** Required when a seller reschedules an overdue follow-up (`follow-up-limits.ts`). */
    rescheduleReason: optionalTrimmed(500),
  })
  .refine(
    (v) =>
      v.title !== undefined ||
      v.typeId !== undefined ||
      v.dueAt !== undefined ||
      v.assignedUserId !== undefined ||
      v.notes !== undefined,
    { message: "No hay cambios que guardar" },
  );
export type UpdateFollowUpInput = z.infer<typeof updateFollowUpSchema>;

const COMPLETION_NOTE_SHORT = `Escribe cómo fue (mínimo ${MIN_COMPLETION_NOTE_LENGTH} caracteres)`;

/** Completing needs a note of how it went: it is the record of that contact. */
export const COMPLETION_TYPE_REQUIRED = "Elige el tipo de interacción";

export const completeFollowUpSchema = z.object({
  id: uuidSchema,
  notes: z
    .string({ error: COMPLETION_NOTE_SHORT })
    .trim()
    .min(MIN_COMPLETION_NOTE_LENGTH, COMPLETION_NOTE_SHORT)
    .max(2000, "Máximo 2000 caracteres"),
  /** Type of the interaction it logs; defaults to the follow-up's own (47). */
  typeId: uuidSchema.optional(),
  ...contactFields,
});
export type CompleteFollowUpInput = z.infer<typeof completeFollowUpSchema>;

export const followUpIdSchema = z.object({ id: uuidSchema });

const CANCEL_REASON_SHORT = `Escribe el motivo (mínimo ${MIN_OVERDUE_NOTE_LENGTH} caracteres)`;

/** Follow-ups are never deleted: cancelling one needs a reason (kept on the row and in the log). */
export const cancelFollowUpSchema = z.object({
  id: uuidSchema,
  reason: z
    .string({ error: CANCEL_REASON_SHORT })
    .trim()
    .min(MIN_OVERDUE_NOTE_LENGTH, CANCEL_REASON_SHORT)
    .max(500, "Máximo 500 caracteres"),
});

/**
 * The agenda tabs. `pending` = all of them; `overdue`, `today`, `upcoming` and `later` are its
 * buckets (`agendaBounds`; overdue is what blocks a seller).
 */
export const followUpStatusFilterSchema = z.enum([
  "pending",
  "overdue",
  "today",
  "upcoming",
  "later",
  "completed",
  "cancelled",
  "all",
]);
export type FollowUpStatusFilter = z.infer<typeof followUpStatusFilterSchema>;

export const agendaViewSchema = z.enum(["list", "board", "week"]);
export type AgendaView = z.infer<typeof agendaViewSchema>;

const optionalDateParam = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v ? new Date(v) : null))
  .pipe(z.date().nullable())
  .catch(null);

/** URL filters of the /follow-ups page. Invalid values fall back to defaults (never widen scope). */
export const agendaFiltersSchema = z.object({
  assignedUserId: z.string().trim().max(64).optional().catch(undefined),
  status: followUpStatusFilterSchema.default("pending").catch("pending"),
  view: agendaViewSchema.default("list").catch("list"),
  from: optionalDateParam,
  to: optionalDateParam,
  /** Week anchor (any day of the week) for the week view. */
  date: optionalDateParam,
});
export type AgendaFilters = z.infer<typeof agendaFiltersSchema>;

/* ---------- client-side form schemas (strings only) ---------- */

const dueAtFormSchema = z
  .string()
  .min(1, "La fecha límite es requerida")
  .refine((v) => !Number.isNaN(new Date(v).getTime()), "Fecha inválida");

export const followUpFormSchema = z.object({
  title: z.string().trim().min(1, "El título es requerido").max(160, "Máximo 160 caracteres"),
  typeId: z.string().optional().default(""),
  dueAt: dueAtFormSchema,
  assignedUserId: z.string().min(1, "Selecciona un responsable"),
  notes: z.string().trim().max(2000, "Máximo 2000 caracteres").optional().default(""),
});
export type FollowUpFormValues = z.input<typeof followUpFormSchema>;

export const rescheduleFormSchema = z.object({ dueAt: dueAtFormSchema });
export type RescheduleFormValues = z.input<typeof rescheduleFormSchema>;

export const completeFormSchema = z.object({
  notes: z.string().trim().max(2000, "Máximo 2000 caracteres").optional().default(""),
});
export type CompleteFormValues = z.input<typeof completeFormSchema>;
