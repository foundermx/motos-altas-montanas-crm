import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { getInactiveStageIds } from "@/features/catalogs/queries/get-catalog-options";
import { PipelineBoard } from "@/features/pipeline/components/pipeline-board";
import { PipelineFilters } from "@/features/pipeline/components/pipeline-filters";
import { getPipelineBoard } from "@/features/pipeline/queries/get-pipeline-board";
import { parsePipelineFilters } from "@/features/pipeline/schemas/pipeline-filters-schema";
import { getSellerOptions } from "@/features/users/queries/get-assignable-users";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage(props: PageProps<"/pipeline">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:view")) forbidden();

  const filters = parsePipelineFilters(await props.searchParams);
  const tenantWide = getDataScope(ctx).kind === "tenant";
  const canManageCatalogs = can(ctx, "catalogs:manage");

  const [board, branchOptions, userOptions, inactiveStageIds] = await Promise.all([
    getPipelineBoard(ctx, filters),
    tenantWide ? getBranchOptions(ctx) : Promise.resolve([]),
    getSellerOptions(ctx),
    canManageCatalogs ? getInactiveStageIds(ctx) : Promise.resolve([]),
  ]);

  const canMove = can(ctx, "prospects:update");

  return (
    <>
      <AppHeader title="Pipeline" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Arrastra los prospectos entre etapas o usa el menú de cada tarjeta." />
        {board.stages.length === 0 ? (
          <EmptyState
            title="No hay etapas configuradas"
            description="El pipeline necesita al menos una etapa activa para mostrar prospectos."
            action={
              canManageCatalogs ? (
                <Button asChild>
                  <Link href="/catalogs">Configurar etapas</Link>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* useSearchParams in a client component needs a Suspense boundary. */}
            <Suspense fallback={null}>
              <PipelineFilters
                branches={branchOptions}
                sellers={userOptions.map((u) => ({ id: u.id, name: u.name }))}
              />
            </Suspense>
            <PipelineBoard
              stages={board.stages}
              canMove={canMove}
              canReopenConverted={can(ctx, "prospects:reopen_converted")}
              canReorder={canManageCatalogs}
              inactiveStageIds={inactiveStageIds}
              currentUserId={ctx.userId}
              canCancelAny={can(ctx, "prospects:cancel_any")}
            />
          </>
        )}
      </div>
    </>
  );
}
