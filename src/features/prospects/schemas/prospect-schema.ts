import { z } from "zod";

import {
  creditStatusEnum,
  leadTemperatureEnum,
  paymentInstrumentEnum,
  paymentMethodEnum,
  type CreditStatus,
  type LeadTemperature,
  type PaymentInstrument,
  type PaymentMethod,
} from "@/db/schema/prospects";
import { DISPLAY_TIME_ZONE } from "@/lib/utils/format";
import { isValidPhone, normalizePhone } from "@/lib/utils/phone";
import {
  optionalTrimmed,
  requiredTrimmed,
  userIdSchema,
  uuidSchema,
} from "@/lib/validation/common";

import { ASSIGNEE_REQUIRED } from "../services/assignee-rules";
import { conversionBlocker } from "../services/convert-rules";
import { MAX_PRODUCT_QUANTITY, productLinesIssues } from "../services/product-lines";
import { purchaseDateIssue } from "../services/purchase-date";
import {
  FIRST_INTERACTION_OUTCOME_REQUIRED,
  FIRST_INTERACTION_TYPE_REQUIRED,
} from "../services/stage-history-rules";
import { DELETION_NOTE_TOO_SHORT, MIN_DELETION_NOTE_LENGTH } from "../services/prospect-retention";
import {
  effectiveTemperature,
  temperatureIssues,
  type TemperatureProfile,
} from "../services/temperature";

/** Optional UUID that also accepts `""` from selects (normalized to `null`). */
const optionalUuid = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(uuidSchema.nullable())
  .nullable()
  .optional();

/** Optional Better Auth user id that also accepts `""` (normalized to `null`). */
const optionalUserId = z
  .string()
  .trim()
  .max(64)
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

/** `message`: the full "X es requerido/a", so each field keeps its gender. */
const requiredUuid = (message: string) =>
  z.string({ error: message }).trim().min(1, message).pipe(uuidSchema);

/** Phone is required and must be a national number (optional Mexican prefix). */
const requiredPhoneSchema = z
  .string({ error: "Teléfono es requerido" })
  .trim()
  .min(1, "Teléfono es requerido")
  .max(30, "Máximo 30 caracteres")
  .regex(/^[0-9+()\-\s.]*$/, "Teléfono inválido")
  .refine(isValidPhone, "Captura 10 dígitos, con o sin +52");

/** `YYYY-MM-DD` (date input) or empty → null. */
const optionalDateString = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .pipe(z.iso.date({ error: "Fecha inválida" }).nullable())
  .nullable()
  .optional();

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.enum(values).nullable())
    .nullable()
    .optional();

const quantitySchema = z.coerce
  .number({ error: "Cantidad inválida" })
  .int("Cantidad inválida")
  .min(1, "Mínimo 1")
  .max(MAX_PRODUCT_QUANTITY, `Máximo ${MAX_PRODUCT_QUANTITY}`);

/** Motos of the lead; the first one is the principal (`prospects.product_id`). */
const productLinesSchema = z
  .array(
    z.object({ productId: requiredUuid("Moto de interés es requerida"), quantity: quantitySchema }),
    {
      error: "Moto de interés es requerida",
    },
  )
  .min(1, "Moto de interés es requerida");

/**
 * Optional for a Frío lead; Tibio and Caliente require it (`temperatureIssues`). When present it
 * must be well formed. "" ⇒ null.
 */
const prospectEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(160, "Máximo 160 caracteres")
  .transform((v) => (v === "" ? null : v))
  .pipe(z.email({ error: "Correo inválido" }).nullable())
  .nullable()
  .optional();

/** Contact + commercial fields editable by users (shared by create/update). */
export const prospectFieldsSchema = z.object({
  firstName: requiredTrimmed(80, "Nombre"),
  lastName: optionalTrimmed(80),
  /** Stored as digits only: the 10-digit national number ("555-555-0104" → "5555550104"). */
  phone: requiredPhoneSchema.transform((v) => normalizePhone(v) ?? v),
  email: prospectEmailSchema,
  contactMethodId: optionalUuid,
  sourceId: requiredUuid("Elige cómo llegó"),
  /** One moto by default; several models / units only for cash (`product-lines.ts`). */
  products: productLinesSchema,
  temperature: z.enum(leadTemperatureEnum.enumValues).default("cold"),
  expectedPurchaseDate: optionalDateString,
  paymentMethod: optionalEnum(paymentMethodEnum.enumValues),
  /** Card or cash; required for cash purchases, always card when financed. */
  paymentInstrument: optionalEnum(paymentInstrumentEnum.enumValues),
  financingCompanyId: optionalUuid,
  creditStatus: optionalEnum(creditStatusEnum.enumValues),
  hasDownPayment: z.boolean().default(false),
  notes: optionalTrimmed(2000),
  /** Set after the user saw the "same name already registered" warning and chose to continue. */
  confirmDuplicateName: z.boolean().default(false),
});

type CommercialRefineInput = Omit<TemperatureProfile, "productId"> & {
  temperature: LeadTemperature;
  paymentInstrument?: string | null;
  products: { productId: string; quantity: number }[];
};

/**
 * Adds one issue per missing field the effective temperature requires (an approved credit lifts
 * Frío to Tibio), plus the payment-instrument and moto-lines rules.
 * The temperature's "moto" requirement is reported on `products`.
 */
function refineCommercial(
  v: CommercialRefineInput,
  ctx: z.RefinementCtx,
  labels?: Parameters<typeof temperatureIssues>[2],
): void {
  const profile = { ...v, productId: v.products[0]?.productId ?? null };
  const temperature = effectiveTemperature(v.temperature, v);
  if (v.paymentMethod === "cash" && !v.paymentInstrument) {
    ctx.addIssue({
      code: "custom",
      message: "Forma de pago es requerida",
      path: ["paymentInstrument"],
    });
  }
  for (const issue of temperatureIssues(temperature, profile, labels)) {
    const path = issue.field === "productId" ? "products" : issue.field;
    ctx.addIssue({ code: "custom", message: issue.message, path: [path] });
  }
  for (const issue of productLinesIssues(v.products, v.paymentMethod)) {
    ctx.addIssue({ code: "custom", message: issue.message, path: ["products"] });
  }
}

/** Stores the temperature the data imposes (approved credit ⇒ Caliente) over the one sent. */
function applyForcedTemperature<T extends CommercialRefineInput>(v: T): T {
  return { ...v, temperature: effectiveTemperature(v.temperature, v) };
}

export const createProspectSchema = prospectFieldsSchema
  .extend({
    /** Required for tenant-wide roles; ignored (pinned to ctx.branchId) for branch-scoped roles. */
    branchId: optionalUuid,
    /** Sellers are always self-assigned; other roles must pick one (`pickCreationAssignee`). */
    assignedUserId: optionalUserId,
    /** Defaults to the tenant's default stage. */
    stageId: optionalUuid,
    /** Required when the initial stage is past Nuevo (`needsFirstInteraction`). */
    firstInteractionTypeId: optionalUuid,
    firstInteractionOutcomeId: optionalUuid,
    /** An authorizer pressed «Llegamos a un acuerdo» for a phone that is another seller's lead. */
    confirmPhoneAgreement: z.boolean().default(false),
  })
  .superRefine(refineCommercial)
  .transform(applyForcedTemperature);
export type CreateProspectInput = z.infer<typeof createProspectSchema>;

export const updateProspectSchema = prospectFieldsSchema
  .extend({
    id: uuidSchema,
    /**
     * Required when editing: a missing value must never fall back to Frío and overwrite the saved
     * temperature (only a new lead starts at Frío by default).
     */
    temperature: z.enum(leadTemperatureEnum.enumValues, { error: "Temperatura es requerida" }),
  })
  .superRefine(refineCommercial)
  .transform(applyForcedTemperature);
export type UpdateProspectInput = z.infer<typeof updateProspectSchema>;

/** Immediate duplicate check while the form is being filled (phone blur / name change). */
export const checkProspectDuplicatesSchema = z.object({
  phone: z.string().trim().max(30).optional().default(""),
  firstName: z.string().trim().max(80).optional().default(""),
  lastName: z.string().trim().max(80).optional().default(""),
  /** Prospect being edited (excluded from the matches). */
  excludeId: uuidSchema.optional(),
  /** Who the new lead is for (a repeated phone of their own lead is a plain block). */
  assignedUserId: optionalUserId,
});
export type CheckProspectDuplicatesInput = z.infer<typeof checkProspectDuplicatesSchema>;

/** Several at once from the list: at most one page of it. */
export const assignProspectsSchema = z.object({
  ids: z.array(uuidSchema).min(1, "Elige al menos un prospecto").max(100, "Máximo 100 a la vez"),
  /** Always someone: a prospect is never left without a responsible seller. */
  assignedUserId: userIdSchema,
});

export const transferProspectBranchSchema = z.object({
  id: uuidSchema,
  branchId: uuidSchema,
  /** Responsible seller valid for the *new* branch (required: never left unassigned). */
  assignedUserId: userIdSchema,
});
export type TransferProspectBranchInput = z.infer<typeof transferProspectBranchSchema>;

export const deleteProspectSchema = z.object({
  id: uuidSchema,
  /** Why it is deleted, kept in the activity log and on the row. */
  note: z
    .string({ error: DELETION_NOTE_TOO_SHORT })
    .trim()
    .min(MIN_DELETION_NOTE_LENGTH, DELETION_NOTE_TOO_SHORT)
    .max(1000, "Máximo 1000 caracteres"),
});
export type DeleteProspectInput = z.infer<typeof deleteProspectSchema>;

/** Client-side form values (react-hook-form). Strings only; the server schema normalizes. */
const prospectFormObject = z.object({
  firstName: z.string().trim().min(1, "Nombre es requerido").max(80, "Máximo 80 caracteres"),
  lastName: z.string().trim().max(80, "Máximo 80 caracteres").optional().default(""),
  phone: requiredPhoneSchema,
  email: z
    .string()
    .trim()
    .max(160, "Máximo 160 caracteres")
    .refine((v) => v === "" || z.email().safeParse(v).success, "Correo inválido")
    .optional()
    .default(""),
  contactMethodId: z.string().optional().default(""),
  sourceId: z.string().min(1, "Elige cómo llegó"),
  branchId: z.string().optional().default(""),
  assignedUserId: z.string().optional().default(""),
  stageId: z.string().optional().default(""),
  firstInteractionTypeId: z.string().optional().default(""),
  firstInteractionOutcomeId: z.string().optional().default(""),
  products: z
    .array(
      z.object({
        productId: z.string().min(1, "Selecciona la moto"),
        quantity: z.string().trim().regex(/^\d+$/, "Cantidad inválida"),
      }),
    )
    .min(1, "Moto de interés es requerida"),
  temperature: z.enum(leadTemperatureEnum.enumValues),
  expectedPurchaseDate: z.string().optional().default(""),
  paymentMethod: z.string().optional().default(""),
  paymentInstrument: z.string().optional().default(""),
  financingCompanyId: z.string().optional().default(""),
  creditStatus: z.string().optional().default(""),
  hasDownPayment: z.boolean().optional().default(false),
  notes: z.string().trim().max(2000, "Máximo 2000 caracteres").optional().default(""),
});

/** The commercial rules on the form's string values; `labels`: the tenant's temperature names. */
function refineForm(labels?: Parameters<typeof temperatureIssues>[2]) {
  return (v: z.output<typeof prospectFormObject>, ctx: z.RefinementCtx) =>
    refineCommercial(
      {
        ...v,
        products: v.products.map((l) => ({ productId: l.productId, quantity: Number(l.quantity) })),
        paymentMethod: (v.paymentMethod || null) as PaymentMethod | null,
        creditStatus: (v.creditStatus || null) as CreditStatus | null,
      },
      ctx,
      labels,
    );
}

export const prospectFormSchema = prospectFormObject.superRefine(refineForm());
export type ProspectFormValues = z.input<typeof prospectFormSchema>;

/**
 * The client form plus the create checks the server runs with tenant data (purchase date not in the
 * past, sale data when the initial stage is Convertido), so the first submit shows every error at
 * once instead of one more after each round trip. The server still runs them all.
 */
export function prospectFormSchemaFor(opts: {
  /** Initial stages that make the lead a sale (create mode; empty when editing). */
  convertedStageIds: readonly string[];
  /** Nuevo stages: any other initial stage needs the first interaction (create mode; null when editing). */
  newStageIds?: readonly string[] | null;
  /** The saved date: an old date that did not change is not an error. */
  previousPurchaseDate: string | null;
  /** Create mode for someone who must name the seller (sellers are pinned to themselves). */
  requireAssignee?: boolean;
  /** The tenant's names for the levels, used in the temperature messages. */
  temperatureLabels?: Parameters<typeof temperatureIssues>[2];
}) {
  return prospectFormObject
    .superRefine(refineForm(opts.temperatureLabels))
    .superRefine((v, ctx) => {
      if (opts.requireAssignee && !v.assignedUserId) {
        ctx.addIssue({ code: "custom", message: ASSIGNEE_REQUIRED, path: ["assignedUserId"] });
      }
      const dateIssue = purchaseDateIssue(
        v.expectedPurchaseDate,
        opts.previousPurchaseDate,
        DISPLAY_TIME_ZONE,
      );
      if (dateIssue) {
        ctx.addIssue({ code: "custom", message: dateIssue, path: ["expectedPurchaseDate"] });
      }
      if (v.stageId && opts.convertedStageIds.includes(v.stageId)) {
        const blocker = conversionBlocker({
          hasDownPayment: v.hasDownPayment ?? false,
          paymentInstrument:
            v.paymentMethod === "financed"
              ? "card"
              : v.paymentMethod === "cash" && v.paymentInstrument
                ? (v.paymentInstrument as PaymentInstrument)
                : null,
        });
        if (blocker) ctx.addIssue({ code: "custom", message: blocker, path: ["stageId"] });
      }
      if (opts.newStageIds && v.stageId && !opts.newStageIds.includes(v.stageId)) {
        if (!v.firstInteractionTypeId) {
          ctx.addIssue({
            code: "custom",
            message: FIRST_INTERACTION_TYPE_REQUIRED,
            path: ["firstInteractionTypeId"],
          });
        }
        if (!v.firstInteractionOutcomeId) {
          ctx.addIssue({
            code: "custom",
            message: FIRST_INTERACTION_OUTCOME_REQUIRED,
            path: ["firstInteractionOutcomeId"],
          });
        }
      }
    });
}
