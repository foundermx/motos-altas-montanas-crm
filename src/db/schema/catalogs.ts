import {
  boolean,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

import { timestamps } from "./_helpers";
import { tenants } from "./tenants";

/**
 * Semantic category of a pipeline stage. Names, colors and order are editable per
 * tenant (M08); the category is what metrics/funnel logic rely on (M07B), so labels can
 * change without breaking reports.
 */
export const pipelineStageCategoryEnum = pgEnum("pipeline_stage_category", [
  "new",
  "contacted",
  "interested",
  "follow_up",
  "not_interested",
  "converted",
]);

export const pipelineStages = pgTable(
  "pipeline_stages",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    name: varchar({ length: 80 }).notNull(),
    /** Any CSS color (hex/oklch). Rendered by StatusBadge. */
    color: varchar({ length: 32 }).notNull().default("#64748b"),
    category: pipelineStageCategoryEnum().notNull(),
    sortOrder: integer().notNull().default(0),
    /** Stage assigned to newly created prospects. Exactly one active default per tenant (enforced in app). */
    isDefault: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    unique("pipeline_stages_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("pipeline_stages_tenant_id_name_unique").on(t.tenantId, t.name),
    index("pipeline_stages_tenant_id_sort_order_idx").on(t.tenantId, t.sortOrder),
  ],
);

/** Generic editable catalogs (M08). Add a new type here when the business needs one. */
export const catalogTypeEnum = pgEnum("catalog_type", [
  "contact_method",
  "interaction_type",
  "interaction_outcome",
  "lead_source",
  "financing_company",
]);

export const catalogItems = pgTable(
  "catalog_items",
  {
    id: uuid().primaryKey().defaultRandom(),
    tenantId: uuid()
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    type: catalogTypeEnum().notNull(),
    label: varchar({ length: 80 }).notNull(),
    color: varchar({ length: 32 }),
    /**
     * interaction_outcome only: stage the outcome leads to ("Lleva a la etapa"). The interaction
     * form offers it when it is further along (`stage-history-rules.ts`). Null = no stage.
     */
    stageId: uuid(),
    sortOrder: integer().notNull().default(0),
    isActive: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      columns: [t.tenantId, t.stageId],
      foreignColumns: [pipelineStages.tenantId, pipelineStages.id],
      name: "catalog_items_tenant_stage_fk",
    }).onDelete("restrict"),
    unique("catalog_items_tenant_id_id_unique").on(t.tenantId, t.id),
    unique("catalog_items_tenant_id_type_label_unique").on(t.tenantId, t.type, t.label),
    index("catalog_items_tenant_id_type_idx").on(t.tenantId, t.type),
  ],
);

export type PipelineStage = typeof pipelineStages.$inferSelect;
export type PipelineStageCategory = (typeof pipelineStageCategoryEnum.enumValues)[number];
export type CatalogItem = typeof catalogItems.$inferSelect;
export type CatalogType = (typeof catalogTypeEnum.enumValues)[number];
