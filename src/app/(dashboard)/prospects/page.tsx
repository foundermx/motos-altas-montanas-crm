import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { ExportCsvButton } from "@/components/shared/export-csv-button";
import { PageHeader } from "@/components/shared/page-header";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { getActiveStages } from "@/features/catalogs/queries/get-catalog-options";
import { getProductOptions } from "@/features/products/queries/get-product-options";
import { NewProspectButton } from "@/features/prospect-exceptions/components/new-prospect-button";
import { getCreationGate } from "@/features/prospect-exceptions/services/creation-gate";
import { ProspectFilters } from "@/features/prospects/components/prospect-filters";
import { ProspectTable } from "@/features/prospects/components/prospect-table";
import { listProspects } from "@/features/prospects/queries/list-prospects";
import {
  hasActiveProspectFilters,
  parseProspectFilters,
  UNASSIGNED,
} from "@/features/prospects/schemas/prospect-filters-schema";
import { getSellerOptions } from "@/features/users/queries/get-assignable-users";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { getParam } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Prospectos" };

export default async function ProspectsPage(props: PageProps<"/prospects">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:view")) forbidden();

  const searchParams = await props.searchParams;
  const filters = parseProspectFilters(searchParams);
  const scope = getDataScope(ctx);
  const canCreate = can(ctx, "prospects:create");

  const [result, branches, sellers, stages, products, gate] = await Promise.all([
    listProspects(ctx, filters),
    getBranchOptions(ctx),
    scope.kind === "own" ? Promise.resolve([]) : getSellerOptions(ctx),
    getActiveStages(ctx),
    getProductOptions(ctx),
    canCreate ? getCreationGate(ctx) : null,
  ]);

  const blocked =
    gate?.kind === "blocked"
      ? {
          overdue: gate.overdue,
          pendingRequestAt: gate.pendingRequest?.createdAt.toISOString() ?? null,
        }
      : null;

  return (
    <>
      <AppHeader title="Prospectos" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          description={`${result.total} en tu alcance`}
          actions={
            <>
              {can(ctx, "prospects:export") ? (
                <ExportCsvButton path="/api/prospects/export" className="ms-0" />
              ) : null}
              {canCreate ? (
                <NewProspectButton
                  blocked={blocked}
                  defaultOpen={getParam(searchParams, "blocked") === "1"}
                />
              ) : null}
            </>
          }
        />
        <ProspectFilters
          branches={
            scope.kind === "tenant" ? branches.map((b) => ({ value: b.id, label: b.name })) : null
          }
          branchLabel={scope.kind === "tenant" ? null : (ctx.branchName ?? null)}
          sellers={
            scope.kind === "own"
              ? null
              : [
                  { value: UNASSIGNED, label: "Sin asignar" },
                  ...sellers.map((u) => ({ value: u.id, label: u.name })),
                ]
          }
          stages={stages.map((s) => ({ value: s.id, label: s.name, color: s.color }))}
          products={products.map((p) => ({ value: p.id, label: p.name }))}
        />
        <ProspectTable
          result={result}
          hasFilters={hasActiveProspectFilters(filters)}
          createAction={canCreate ? <NewProspectButton blocked={blocked} /> : undefined}
        />
      </div>
    </>
  );
}
