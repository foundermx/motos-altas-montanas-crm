import { sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { PipelineStageCategory } from "@/db/schema/catalogs";

/**
 * A stage is painted by its category, never by a per-tenant color (decision 2026-12-19): neutral
 * family that gains accent as the lead advances, green for a sale, gray for a lost lead. Tokens
 * `--stage-*` in globals.css, with their dark versions. An outcome takes the color of the stage it
 * leads to, so "Interesado" looks the same as an outcome and as a stage.
 */
export function stageColor(category: PipelineStageCategory): string {
  return `var(--stage-${category})`;
}

/** Same, selected in SQL. `null` without a stage (outcomes that lead nowhere). */
export function stageColorSql(category: AnyColumn): SQL<string> {
  return sql<string>`'var(--stage-' || ${category}::text || ')'`;
}
