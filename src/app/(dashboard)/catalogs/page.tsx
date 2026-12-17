import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { CATALOG_TYPES } from "@/features/catalogs/catalog-type-labels";
import { CatalogItemsTable } from "@/features/catalogs/components/catalog-items-table";
import { CatalogTabs, type CatalogTab } from "@/features/catalogs/components/catalog-tabs";
import { StagesTable } from "@/features/catalogs/components/stages-table";
import { TemperatureLabelsForm } from "@/features/catalogs/components/temperature-labels-form";
import { getActiveStages } from "@/features/catalogs/queries/get-catalog-options";
import { listCatalogItemsWithUsage } from "@/features/catalogs/queries/list-catalog-items-with-usage";
import { listStagesWithUsage } from "@/features/catalogs/queries/list-stages-with-usage";
import type { CatalogType } from "@/db/schema/catalogs";
import { resolveTemperatureLabels } from "@/features/prospects/prospect-labels";
import { OUTCOME_STAGE_CATEGORIES } from "@/features/prospects/services/stage-history-rules";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { getParam } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Catálogos" };

function parseTab(value: string | undefined): CatalogTab {
  if (value && (CATALOG_TYPES as string[]).includes(value)) return value as CatalogType;
  if (value === "temperatures") return "temperatures";
  return "stages";
}

export default async function CatalogsPage(props: PageProps<"/catalogs">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "catalogs:manage")) forbidden();

  const sp = await props.searchParams;
  const tab = parseTab(getParam(sp, "tab"));

  return (
    <>
      <AppHeader title="Catálogos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Etapas del pipeline, temperaturas y listas configurables del proceso comercial." />
        <CatalogTabs active={tab}>
          {tab === "stages" ? (
            <StagesTable stages={await listStagesWithUsage(ctx)} />
          ) : tab === "temperatures" ? (
            <TemperatureLabelsForm
              labels={resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels)}
            />
          ) : (
            <CatalogItemsTable
              type={tab}
              items={await listCatalogItemsWithUsage(ctx, tab)}
              stageOptions={
                tab === "interaction_outcome"
                  ? (await getActiveStages(ctx))
                      .filter((s) => OUTCOME_STAGE_CATEGORIES.includes(s.category))
                      .map((s) => ({ value: s.id, label: s.name, color: s.color }))
                  : undefined
              }
            />
          )}
        </CatalogTabs>
      </div>
    </>
  );
}
