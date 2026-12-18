import "server-only";
import { NEW_TENANT_ACTIVITY_RETENTION_MONTHS } from "@/lib/audit/retention";

import type { DbExecutor } from "@/db/client";
import { catalogItems, pipelineStages } from "@/db/schema/catalogs";
import { tenants, type TenantSettings } from "@/db/schema/tenants";
import { recordActivity } from "@/lib/audit/record-activity";

import { DEFAULT_CATALOG_ITEMS, DEFAULT_PIPELINE_STAGES } from "./default-catalogs";

export type ProvisionTenantInput = {
  name: string;
  slug: string;
  settings?: TenantSettings;
  /** Actor for the audit trail; null when provisioning from CLI/seed. */
  actorUserId?: string | null;
};

/**
 * Creates a tenant with its default pipeline stages and catalogs. This is the single
 * onboarding primitive; future SaaS onboarding UI should call it rather than duplicate it.
 */
export async function provisionTenant(executor: DbExecutor, input: ProvisionTenantInput) {
  const [tenant] = await executor
    .insert(tenants)
    .values({
      name: input.name,
      slug: input.slug,
      settings: input.settings ?? {
        timezone: "America/Mexico_City",
        currency: "MXN",
        activityRetentionMonths: NEW_TENANT_ACTIVITY_RETENTION_MONTHS,
        locale: "es-MX",
      },
    })
    .returning();
  if (!tenant) throw new Error("Tenant insert returned no row");

  const stages = await executor
    .insert(pipelineStages)
    .values(
      DEFAULT_PIPELINE_STAGES.map((s, i) => ({
        tenantId: tenant.id,
        name: s.name,
        color: s.color,
        category: s.category,
        sortOrder: (i + 1) * 10,
        isDefault: s.isDefault ?? false,
      })),
    )
    .returning({ id: pipelineStages.id, category: pipelineStages.category });
  const stageOf = new Map(stages.map((s) => [s.category, s.id]));

  const catalogRows = (
    Object.keys(DEFAULT_CATALOG_ITEMS) as Array<keyof typeof DEFAULT_CATALOG_ITEMS>
  ).flatMap((type) =>
    DEFAULT_CATALOG_ITEMS[type].map((item, i) => ({
      tenantId: tenant.id,
      type,
      label: item.label,
      color: item.color ?? null,
      stageId: item.stageCategory ? (stageOf.get(item.stageCategory) ?? null) : null,
      sortOrder: (i + 1) * 10,
    })),
  );
  await executor.insert(catalogItems).values(catalogRows);

  await recordActivity(executor, {
    tenantId: tenant.id,
    actorUserId: input.actorUserId ?? null,
    action: "tenant.created",
    entityType: "tenant",
    entityId: tenant.id,
    entityLabel: tenant.name,
  });

  return tenant;
}
