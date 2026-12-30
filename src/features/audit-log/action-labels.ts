import { PRODUCT_TYPE_LABELS } from "@/features/products/schemas/product-schema";
import type { ActivityChanges } from "@/db/schema/activity-logs";
import type { FollowUpStatus } from "@/db/schema/follow-ups";
import type { ProspectExceptionStatus } from "@/db/schema/prospect-creation-exceptions";
import { CATEGORY_LABELS } from "@/features/catalogs/category-labels";
import {
  CREDIT_STATUS_LABELS,
  PAYMENT_INSTRUMENT_LABELS,
  PAYMENT_METHOD_LABELS,
  TEMPERATURE_LABELS,
  type TemperatureLabels,
} from "@/features/prospects/prospect-labels";
import type { ActivityAction, ActivityEntityType, AuditedField } from "@/lib/audit/record-activity";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { formatDate, formatDateTime } from "@/lib/utils/format";

/**
 * Runtime list of every `ActivityAction`. Kept in sync with the union by the type checks
 * below (a missing or extra member fails `tsc`) and by `action-labels.test.ts`.
 */
export const ACTIVITY_ACTIONS = [
  "tenant.created",
  "tenant.settings_updated",
  "tenant.activity_purged",
  "branch.created",
  "branch.updated",
  "branch.deactivated",
  "branch.activated",
  "user.created",
  "user.invited",
  "user.updated",
  "user.role_changed",
  "user.branch_changed",
  "user.deactivated",
  "user.portfolio_transferred",
  "user.activated",
  "user.password_reset",
  "user.password_changed",
  "user.phone_change_requested",
  "user.phone_change_approved",
  "user.phone_change_rejected",
  "product.created",
  "product.updated",
  "product.deactivated",
  "product.activated",
  "catalog.created",
  "catalog.updated",
  "catalog.deactivated",
  "catalog.activated",
  "stage.created",
  "stage.updated",
  "stage.reordered",
  "stage.deactivated",
  "stage.activated",
  "prospect.created",
  "prospect.updated",
  "prospect.temperature_changed",
  "prospect.stage_changed",
  "prospect.assigned",
  "prospect.branch_changed",
  "prospect.deleted",
  "prospect.restored",
  "prospect.duplicate_requested",
  "prospect.duplicate_approved",
  "prospect.duplicate_rejected",
  "prospect_exception.requested",
  "prospect_exception.approved",
  "prospect_exception.rejected",
  "prospect_exception.approval_undone",
  "interaction.created",
  "interaction.deleted",
  "follow_up.created",
  "follow_up.updated",
  "follow_up.completed",
  "follow_up.cancelled",
  "follow_up.deleted",
] as const satisfies readonly ActivityAction[];

// Compile-time exhaustiveness: every union member must appear in ACTIVITY_ACTIONS.
type MissingAction = Exclude<ActivityAction, (typeof ACTIVITY_ACTIONS)[number]>;
const _allActionsListed: MissingAction extends never ? true : never = true;
void _allActionsListed;

export const ACTIVITY_ENTITY_TYPES = [
  "tenant",
  "branch",
  "user",
  "product",
  "catalog_item",
  "pipeline_stage",
  "prospect",
  "prospect_exception",
  "interaction",
  "follow_up",
] as const satisfies readonly ActivityEntityType[];

type MissingEntity = Exclude<ActivityEntityType, (typeof ACTIVITY_ENTITY_TYPES)[number]>;
const _allEntitiesListed: MissingEntity extends never ? true : never = true;
void _allEntitiesListed;

/** Spanish labels for each action (verb phrase, third person). */
export const ACTION_LABELS: Record<ActivityAction, string> = {
  "tenant.created": "Creó la organización",
  "tenant.settings_updated": "Actualizó la configuración",
  "tenant.activity_purged": "Purgó la bitácora",
  "branch.created": "Creó la sucursal",
  "branch.updated": "Editó la sucursal",
  "branch.deactivated": "Desactivó la sucursal",
  "branch.activated": "Activó la sucursal",
  "user.created": "Creó el usuario",
  "user.invited": "Generó un enlace de invitación para",
  "user.updated": "Editó el usuario",
  "user.role_changed": "Cambió el rol",
  "user.branch_changed": "Cambió la sucursal del usuario",
  "user.deactivated": "Dio de baja al usuario",
  "user.portfolio_transferred": "Pasó la cartera de",
  "user.activated": "Activó el usuario",
  "user.password_reset": "Restableció la contraseña",
  "user.password_changed": "Cambió su contraseña",
  "user.phone_change_requested": "Solicitó cambiar su WhatsApp",
  "user.phone_change_approved": "Aprobó el cambio de WhatsApp",
  "user.phone_change_rejected": "Rechazó el cambio de WhatsApp",
  "product.created": "Creó el producto",
  "product.updated": "Editó el producto",
  "product.deactivated": "Desactivó el producto",
  "product.activated": "Activó el producto",
  "catalog.created": "Creó el elemento de catálogo",
  "catalog.updated": "Editó el elemento de catálogo",
  "catalog.deactivated": "Desactivó el elemento de catálogo",
  "catalog.activated": "Activó el elemento de catálogo",
  "stage.created": "Creó la etapa",
  "stage.updated": "Editó la etapa",
  "stage.reordered": "Reordenó las etapas",
  "stage.deactivated": "Desactivó la etapa",
  "stage.activated": "Activó la etapa",
  "prospect.created": "Creó el prospecto",
  "prospect.updated": "Editó el prospecto",
  "prospect.temperature_changed": "Cambió la temperatura",
  "prospect.stage_changed": "Cambió la etapa",
  "prospect.assigned": "Reasignó el prospecto",
  "prospect.branch_changed": "Transfirió de sucursal",
  "prospect.deleted": "Eliminó el prospecto",
  "prospect.restored": "Restauró el prospecto",
  "prospect.duplicate_requested": "Intentó registrar este cliente (ya lo atiende otro vendedor)",
  "prospect.duplicate_approved": "Llegamos a un acuerdo: autorizó registrar el cliente repetido",
  "prospect.duplicate_rejected": "Rechazó registrar el cliente repetido",
  "prospect_exception.requested": "Solicitó autorización para registrar un prospecto",
  "prospect_exception.approved": "Autorizó registrar un prospecto",
  "prospect_exception.rejected": "Rechazó la autorización para registrar un prospecto",
  "prospect_exception.approval_undone": "Deshizo la autorización para registrar un prospecto",
  "interaction.created": "Registró una interacción",
  "interaction.deleted": "Eliminó una interacción",
  "follow_up.created": "Programó un seguimiento",
  "follow_up.updated": "Editó un seguimiento",
  "follow_up.completed": "Completó un seguimiento",
  "follow_up.cancelled": "Canceló un seguimiento",
  "follow_up.deleted": "Eliminó un seguimiento",
};

export const ENTITY_TYPE_LABELS: Record<ActivityEntityType, string> = {
  tenant: "Organización",
  branch: "Sucursal",
  user: "Usuario",
  product: "Producto",
  catalog_item: "Catálogo",
  pipeline_stage: "Etapa",
  prospect: "Prospecto",
  prospect_exception: "Autorización de alta",
  interaction: "Interacción",
  follow_up: "Seguimiento",
};

/** Maps the `<entity>` prefix of an action to the entity type it operates on. */
const ACTION_PREFIX_ENTITY: Record<string, ActivityEntityType> = {
  tenant: "tenant",
  branch: "branch",
  user: "user",
  product: "product",
  catalog: "catalog_item",
  stage: "pipeline_stage",
  prospect: "prospect",
  prospect_exception: "prospect_exception",
  interaction: "interaction",
  follow_up: "follow_up",
};

/** Entity type an action belongs to (derived from its prefix). */
export function actionEntityType(action: string): ActivityEntityType | null {
  const prefix = action.split(".")[0] ?? "";
  return ACTION_PREFIX_ENTITY[prefix] ?? null;
}

export type ActionOption = { value: ActivityAction; label: string };
export type ActionGroup = {
  entityType: ActivityEntityType;
  label: string;
  actions: ActionOption[];
};

/** Actions grouped by entity, in the order of `ACTIVITY_ENTITY_TYPES` (for grouped selects). */
/**
 * Entity types whose entries carry a branch: all that a branch manager's log can hold (it only
 * shows rows of their branch). Organization, branches, products, catalogs and stages are
 * tenant-level, so their filters are not offered to them.
 */
export const BRANCH_ENTITY_TYPES = [
  "user",
  "prospect",
  "prospect_exception",
  "interaction",
  "follow_up",
] as const satisfies readonly ActivityEntityType[];

export const ACTION_GROUPS: ActionGroup[] = ACTIVITY_ENTITY_TYPES.map((entityType) => ({
  entityType,
  label: ENTITY_TYPE_LABELS[entityType],
  actions: ACTIVITY_ACTIONS.filter((a) => actionEntityType(a) === entityType).map((a) => ({
    value: a,
    label: ACTION_LABELS[a],
  })),
})).filter((g) => g.actions.length > 0);

/**
 * Spanish label of every audited field (keys of `changes`): a missing `AuditedField` fails `tsc`.
 * The extra keys are for rows already stored.
 */
export const FIELD_LABELS: Record<AuditedField, string> & Record<string, string | undefined> = {
  name: "Nombre",
  firstName: "Nombre",
  lastName: "Apellido",
  email: "Correo",
  phone: "Teléfono",
  whatsapp: "WhatsApp",
  address: "Dirección",
  city: "Ciudad",
  code: "Código",
  role: "Rol",
  branchId: "Sucursal",
  branch: "Sucursal",
  isActive: "Activo",
  assignedUserId: "Responsable",
  assignedUser: "Responsable",
  stage: "Etapa",
  stageId: "Etapa",
  status: "Estado",
  source: "Origen",
  leadSourceId: "Origen",
  contactMethodId: "Medio de contacto",
  interactionTypeId: "Tipo de interacción",
  outcomeId: "Resultado",
  notes: "Notas",
  note: "Nota",
  description: "Descripción",
  brand: "Marca",
  model: "Modelo",
  year: "Año",
  price: "Precio",
  sku: "SKU",
  color: "Color",
  category: "Categoría",
  activityRetentionMonths: "Retención de la bitácora (meses)",
  followUpRescheduleDays: "Días para reprogramar vencidos",
  prospectDeleteAfterMonths: "Eliminar prospectos manualmente tras (meses)",
  prospectAutoDeleteMonths: "Eliminación automática tras (meses)",
  sessionIdleMinutes: "Cerrar sesión por inactividad tras (minutos)",
  "temperature.cold": "Temperatura «Frío»",
  "temperature.warm": "Temperatura «Tibio»",
  "temperature.hot": "Temperatura «Caliente»",
  deletionNote: "Motivo de eliminación",
  blockedAssignee: "Asignado a vendedor bloqueado",
  homonymOf: "Homónimo confirmado de",
  sortOrder: "Orden",
  dueAt: "Fecha programada",
  scheduledAt: "Fecha programada",
  completedAt: "Completado el",
  cancelledAt: "Cancelado el",
  occurredAt: "Fecha",
  products: "Motos de interés",
  paymentInstrument: "Forma de pago",
  settings: "Configuración",
  currency: "Moneda",
  timezone: "Zona horaria",
  password: "Contraseña",
  sourceId: "Origen",
  temperature: "Temperatura",
  expectedPurchaseDate: "Fecha estimada de compra",
  paymentMethod: "Método de pago",
  type: "Tipo",
  financingCompanyId: "Financiera",
  creditStatus: "Estatus del crédito",
  hasDownPayment: "Enganche",
  title: "Título",
  typeId: "Tipo",
  whatsappPhone: "WhatsApp",
  label: "Nombre",
  isDefault: "Predeterminada",
  productId: "Moto",
  lostReason: "Motivo de cancelación",
};

const STATUS_LABELS: Record<FollowUpStatus | ProspectExceptionStatus, string> = {
  pending: "Pendiente",
  completed: "Completado",
  cancelled: "Cancelado",
  approved: "Autorizada",
  rejected: "Rechazada",
  used: "Utilizada",
};

/**
 * Spanish for stored enum values, per field: the same maps the rest of the app shows. Each one is
 * a `Record` over its enum, so a new value without a label fails `tsc`.
 */
const VALUE_LABELS: Partial<Record<string, Record<string, string>>> = {
  status: STATUS_LABELS,
  temperature: TEMPERATURE_LABELS,
  paymentMethod: PAYMENT_METHOD_LABELS,
  type: PRODUCT_TYPE_LABELS,
  paymentInstrument: PAYMENT_INSTRUMENT_LABELS,
  creditStatus: CREDIT_STATUS_LABELS,
  category: CATEGORY_LABELS,
  role: ROLE_LABELS,
} satisfies Partial<Record<AuditedField, Record<string, string>>>;

/** Changed fields that store a reference: shown with the referenced name (see `labelChangeIds`). */
export const ID_CHANGE_FIELDS = [
  "contactMethodId",
  "sourceId",
  "leadSourceId",
  "financingCompanyId",
  "interactionTypeId",
  "outcomeId",
  "typeId",
  "stageId",
  "productId",
  "branchId",
  "assignedUserId",
] as const;

type MissingIdField = Exclude<
  Extract<AuditedField, `${string}Id`>,
  (typeof ID_CHANGE_FIELDS)[number]
>;
const _allIdFieldsListed: MissingIdField extends never ? true : never = true;
void _allIdFieldsListed;

/** Shown instead of an id whose record no longer exists: the log never prints a raw id. */
export const DELETED_LABEL = "(eliminado)";

/** Replaces ids with their names (`names`: id → name, loaded by the query). */
export function labelChangeIds(
  changes: ActivityChanges | null,
  names: ReadonlyMap<string, string>,
): ActivityChanges | null {
  if (!changes) return changes;
  const name = (v: unknown) => (typeof v === "string" && v ? (names.get(v) ?? DELETED_LABEL) : v);
  const out: ActivityChanges = { ...changes };
  for (const field of ID_CHANGE_FIELDS) {
    const diff = out[field];
    if (diff) out[field] = { from: name(diff.from), to: name(diff.to) };
  }
  return out;
}

/** Shows the temperature with the names this tenant gave its levels (Catálogos → Temperaturas). */
export function labelChangeTemperature(
  changes: ActivityChanges | null,
  labels: TemperatureLabels,
): ActivityChanges | null {
  const diff = changes?.temperature;
  if (!diff) return changes;
  const label = (v: unknown) =>
    typeof v === "string" && Object.hasOwn(labels, v) ? labels[v as keyof typeof labels].label : v;
  return { ...changes, temperature: { from: label(diff.from), to: label(diff.to) } };
}

/** Date-only columns ("fecha estimada de compra"): noon keeps the day whatever the zone. */
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * Spanish label for a `changes` key. The types cover what the app writes today; a key they don't
 * know (an old row) stands out in development and never shows its internal name in production.
 */
export function fieldLabel(field: string): string {
  const label = FIELD_LABELS[field];
  if (label) return label;
  return process.env.NODE_ENV === "production" ? "Otro dato" : `⚠ Sin traducción: ${field}`;
}

function humanize(key: string): string {
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_.-]+/g, " ")
    .trim()
    .toLowerCase();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

/** Compact, safe string for any audited value (never throws, never prints "[object Object]"). */
export function formatChangeValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (DATE_ONLY_RE.test(value)) return formatDate(`${value}T12:00:00`);
    if (ISO_DATE_RE.test(value) && !Number.isNaN(Date.parse(value))) return formatDateTime(value);
    return value;
  }
  if (value instanceof Date) return formatDateTime(value);
  if (Array.isArray(value)) return value.map(formatChangeValue).join(", ");
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function formatFieldValue(field: string, value: unknown): string {
  const label = typeof value === "string" ? VALUE_LABELS[field]?.[value] : undefined;
  return label ?? formatChangeValue(value);
}

/** Metadata worth showing in the detail, in Spanish; anything else (ids, internals) stays hidden. */
const METADATA_LABELS: Record<string, string> = {
  typeLabel: "Tipo",
  outcomeLabel: "Resultado",
  occurredAt: "Fecha de la interacción",
  notes: "Notas",
  note: "Nota",
  reason: "Motivo",
  requestedPhone: "Número solicitado",
  lostReason: "Motivo de la cancelación",
  prospectName: "Prospecto",
  folio: "Folio",
  stageName: "Etapa",
  branchName: "Sucursal",
  assignedUserName: "Vendedor",
  transferredToName: "Transferido a",
  temperature: "Temperatura",
  dueAt: "Fecha programada",
  completedAt: "Completado el",
  overdueCount: "Seguimientos vencidos",
  assigneeOverdueCount: "Vencidos del vendedor",
  movedProspects: "Prospectos movidos",
  transferredProspects: "Prospectos transferidos",
  transferredFollowUps: "Seguimientos transferidos",
  movedFollowUps: "Seguimientos movidos",
  inactiveMonths: "Meses sin actividad",
  role: "Rol",
  automatic: "Automático",
};

/**
 * "automático: <motivo>" for an entry the system made on its own (credit rule, data correction,
 * follow-up closed by a stage change); `null` for a person's own change.
 */
export function automaticNote(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const m = metadata as Record<string, unknown>;
  if (m.automatic !== true) return null;
  return typeof m.reason === "string" && m.reason ? `automático: ${m.reason}` : "automático";
}

/** The entry's metadata as label/value pairs: no JSON, no internal ids (46). */
export function readableMetadata(metadata: unknown): { label: string; value: string }[] {
  if (!metadata || typeof metadata !== "object") return [];
  return Object.entries(metadata as Record<string, unknown>).flatMap(([key, value]) => {
    const label = METADATA_LABELS[key];
    if (!label || value === null || value === undefined || value === "") return [];
    if (typeof value === "object" && !(value instanceof Date)) return [];
    const text =
      key === "folio" && typeof value === "number"
        ? `#${value}`
        : key === "temperature" && typeof value === "string"
          ? (TEMPERATURE_LABELS[value as keyof typeof TEMPERATURE_LABELS] ?? value)
          : key === "role" && typeof value === "string"
            ? (ROLE_LABELS[value as keyof typeof ROLE_LABELS] ?? value)
            : formatChangeValue(value);
    return [{ label, value: text }];
  });
}

export type ChangeSummary = { field: string; label: string; from: string; to: string };

/** Flattens `changes` into labeled `from → to` entries (stable order). */
export function summarizeChanges(changes: ActivityChanges | null | undefined): ChangeSummary[] {
  if (!changes || typeof changes !== "object") return [];
  return Object.entries(changes).map(([field, diff]) => ({
    field,
    label: fieldLabel(field),
    from: formatFieldValue(field, diff?.from),
    to: formatFieldValue(field, diff?.to),
  }));
}

export type ActivityDescriptionInput = {
  action: string;
  entityType: string;
  entityLabel?: string | null;
  changes?: ActivityChanges | null;
};

export type ActivityDescription = {
  /** e.g. "Cambió la etapa" */
  actionLabel: string;
  /** Entity type label, e.g. "Prospecto" */
  entityLabel: string;
  /** One-line, human readable summary of the whole entry. */
  summary: string;
};

function isKnownAction(action: string): action is ActivityAction {
  return Object.hasOwn(ACTION_LABELS, action);
}

function isKnownEntity(type: string): type is ActivityEntityType {
  return Object.hasOwn(ENTITY_TYPE_LABELS, type);
}

/** Labels for an action / entity type; unknown values (older data) degrade to readable text. */
export function actionLabel(action: string): string {
  return isKnownAction(action) ? ACTION_LABELS[action] : humanize(action);
}

export function entityTypeLabel(type: string): string {
  return isKnownEntity(type) ? ENTITY_TYPE_LABELS[type] : humanize(type);
}

/**
 * Describes an activity row for display: `actionLabel` + entity type label + a one-line summary
 * like `Cambió la etapa · Prospecto «Ana López» · Etapa: Nuevo → Contactado`.
 */
export function describeActivity(row: ActivityDescriptionInput): ActivityDescription {
  const aLabel = actionLabel(row.action);
  const eLabel = entityTypeLabel(row.entityType);
  const parts = [aLabel, row.entityLabel ? `${eLabel} «${row.entityLabel}»` : eLabel];
  const changes = summarizeChanges(row.changes);
  if (changes.length > 0) {
    const shown = changes.slice(0, 3).map((c) => `${c.label}: ${c.from} → ${c.to}`);
    const rest = changes.length - shown.length;
    parts.push(shown.join(", ") + (rest > 0 ? ` (+${rest})` : ""));
  }
  return { actionLabel: aLabel, entityLabel: eLabel, summary: parts.join(" · ") };
}

/** Where an entity can be opened in the app (null when it has no page). */
export function entityHref(entityType: string, entityId: string): string | null {
  switch (entityType) {
    case "prospect":
      return `/prospects/${entityId}`;
    case "user":
      return `/users/${entityId}`;
    case "branch":
      return "/branches";
    case "product":
      return "/products";
    case "catalog_item":
    case "pipeline_stage":
      return "/catalogs";
    case "tenant":
      return "/settings";
    default:
      return null;
  }
}
