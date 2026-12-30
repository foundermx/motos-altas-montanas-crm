import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { getActiveStages } from "@/features/catalogs/queries/get-catalog-options";
import { getProductOptions } from "@/features/products/queries/get-product-options";
import { ProspectFilters } from "@/features/prospects/components/prospect-filters";
import { ProspectTable } from "@/features/prospects/components/prospect-table";
import { getAssigneeOptions } from "@/features/prospects/queries/get-assignee-options";
import { listProspects } from "@/features/prospects/queries/list-prospects";
import {
  hasActiveProspectFilters,
  parseProspectFilters,
  UNASSIGNED,
} from "@/features/prospects/schemas/prospect-filters-schema";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Prospectos libres" };

/** Open leads without a seller (theirs was dismissed), to hand out one by one or several at once. */
export default async function FreeProspectsPage(props: PageProps<"/free-prospects">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:assign")) forbidden();

  // Whatever the URL says, this page only lists open leads without a seller.
  const filters = { ...parseProspectFilters(await props.searchParams), assignedUserId: undefined };
  const scope = getDataScope(ctx);
  const [result, branches, stages, products, assignees] = await Promise.all([
    listProspects(ctx, { ...filters, assignedUserId: UNASSIGNED, open: "1" }),
    getBranchOptions(ctx),
    getActiveStages(ctx),
    getProductOptions(ctx),
    getAssigneeOptions(ctx),
  ]);

  return (
    <>
      <AppHeader title="Prospectos libres" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          description={`${result.total === 1 ? "1 prospecto" : `${result.total} prospectos`} sin vendedor. Asígnalos para que alguien les dé seguimiento.`}
        />
        <ProspectFilters
          branches={
            scope.kind === "tenant" ? branches.map((b) => ({ value: b.id, label: b.name })) : null
          }
          branchLabel={scope.kind === "branch" ? (ctx.branchName ?? null) : null}
          sellers={null}
          stages={stages
            .filter((s) => s.category !== "converted" && s.category !== "not_interested")
            .map((s) => ({ value: s.id, label: s.name, color: s.color }))}
          products={products.map((p) => ({ value: p.id, label: p.name }))}
        />
        <ProspectTable
          result={result}
          sort={filters}
          showSeller
          showBranch={scope.kind === "tenant"}
          assignees={assignees}
          hasFilters={hasActiveProspectFilters(filters)}
          empty={{
            title: "Sin prospectos libres",
            description:
              "Cuando se despide a un vendedor, sus prospectos abiertos quedan aquí para asignarlos a otro.",
          }}
        />
      </div>
    </>
  );
}
