import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { ExceptionsTable } from "@/features/prospect-exceptions/components/exceptions-table";
import { listProspectExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Autorizaciones" };

export default async function AuthorizationsPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:authorize_exception")) forbidden();

  const rows = await listProspectExceptions(ctx);

  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title="Autorizaciones"
          description="Vendedores con seguimientos vencidos que piden registrar un prospecto. Una autorización vale para 1 alta y vence al final del día."
        />
        <ExceptionsTable
          rows={rows.map((r) => ({
            id: r.id,
            status: r.status,
            sellerName: r.sellerName,
            branchName: r.branchName,
            overdueCount: r.overdueCount,
            reason: r.reason,
            createdAt: r.createdAt.toISOString(),
            decidedByName: r.decidedByName,
            decidedAt: r.decidedAt?.toISOString() ?? null,
          }))}
        />
      </div>
    </>
  );
}
