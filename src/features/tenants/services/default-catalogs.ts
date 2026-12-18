import type { CatalogType, PipelineStageCategory } from "@/db/schema/catalogs";

/**
 * Generic starting catalogs provisioned for EVERY new tenant. They are editable per tenant
 * (M08) — nothing here is specific to a client.
 */
export const DEFAULT_PIPELINE_STAGES: ReadonlyArray<{
  name: string;
  color: string;
  category: PipelineStageCategory;
  isDefault?: boolean;
}> = [
  { name: "Nuevo", color: "#3b82f6", category: "new", isDefault: true },
  { name: "Contactado", color: "#8b5cf6", category: "contacted" },
  { name: "Interesado", color: "#f59e0b", category: "interested" },
  { name: "En seguimiento", color: "#06b6d4", category: "follow_up" },
  { name: "No interesado", color: "#ef4444", category: "not_interested" },
  { name: "Convertido", color: "#22c55e", category: "converted" },
];

/**
 * `stageCategory` = "Lleva a la etapa" of an interaction outcome: the interaction form offers moving
 * the lead to the tenant's stage of that category (never backwards, see `outcomeStageOffer`); the
 * cancellation stage asks for the reason. Nuevo = no contact: it never counts to move the lead.
 */
export const DEFAULT_CATALOG_ITEMS: Record<
  CatalogType,
  ReadonlyArray<{ label: string; color?: string; stageCategory?: PipelineStageCategory }>
> = {
  contact_method: [
    { label: "Llamada" },
    { label: "WhatsApp" },
    { label: "Correo" },
    { label: "Visita en sucursal" },
    { label: "Redes sociales" },
  ],
  interaction_type: [{ label: "Llamada" }, { label: "Mensaje" }, { label: "Visita" }],
  interaction_outcome: [
    { label: "Contestó", color: "#22c55e", stageCategory: "contacted" },
    { label: "No contestó", color: "#f59e0b", stageCategory: "new" },
    { label: "Interesado", color: "#3b82f6", stageCategory: "interested" },
    { label: "No interesado", color: "#ef4444", stageCategory: "not_interested" },
    { label: "Reagendar", color: "#8b5cf6" },
    { label: "Cita agendada", color: "#06b6d4", stageCategory: "follow_up" },
    { label: "Incontactable", color: "#64748b", stageCategory: "new" },
  ],
  lead_source: [
    { label: "Facebook" },
    { label: "Instagram" },
    { label: "Recomendación" },
    { label: "Sucursal" },
    { label: "Sitio web" },
    { label: "Otro" },
  ],
  // Financing companies are business-specific: each tenant captures its own.
  financing_company: [],
};
