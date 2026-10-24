import type { CatalogType } from "@/db/schema/catalogs";

/** Spanish labels per editable catalog type (safe for client use). */
export const CATALOG_TYPE_LABELS: Record<CatalogType, string> = {
  contact_method: "Métodos de contacto",
  interaction_type: "Tipos de interacción",
  interaction_outcome: "Resultados de interacción",
  lead_source: "Origen del lead",
  financing_company: "Financieras",
};

/** Singular noun used in dialogs and toasts. */
export const CATALOG_TYPE_SINGULAR: Record<CatalogType, string> = {
  contact_method: "método de contacto",
  interaction_type: "tipo de interacción",
  interaction_outcome: "resultado de interacción",
  lead_source: "origen",
  financing_company: "financiera",
};

/** What the usage column counts for each type. */
export const CATALOG_TYPE_USAGE_LABEL: Record<CatalogType, string> = {
  contact_method: "Prospectos",
  interaction_type: "Interacciones y seguimientos",
  interaction_outcome: "Interacciones",
  lead_source: "Prospectos",
  financing_company: "Prospectos",
};

export const CATALOG_TYPES = Object.keys(CATALOG_TYPE_LABELS) as CatalogType[];
