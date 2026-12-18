import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { BlockedSellers } from "@/features/prospect-exceptions/components/blocked-sellers";
import { ExceptionsTable } from "@/features/prospect-exceptions/components/exceptions-table";
import { listBlockedSellers } from "@/features/prospect-exceptions/queries/list-blocked-sellers";
import { listProspectExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { tenantTimeZone } from "@/lib/utils/time-zone";

export const metadata: Metadata = { title: "Autorizaciones" };

export default async function AuthorizationsPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:authorize_exception")) forbidden();

  const [sellers, rows] = await Promise.all([listBlockedSellers(ctx), listProspectExceptions(ctx)]);
  // "hora de Ciudad de México" for the approval's "válida hasta las 23:59 de hoy (…)".
  const zoneLabel =
    new Intl.DateTimeFormat("es-MX", {
      timeZone: tenantTimeZone(ctx),
      timeZoneName: "shortGeneric",
    })
      .formatToParts()
      .find((p) => p.type === "timeZoneName")?.value ?? tenantTimeZone(ctx);

  return (
    <>
      <AppHeader title="Autorizaciones" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Un vendedor con seguimientos vencidos no puede registrar prospectos hasta completarlos. Una autorización vale para 1 alta y vence al final del día." />
        <section className="flex flex-col gap-3" aria-labelledby="blocked-title">
          <h2 id="blocked-title" className="text-lg font-semibold">
            Vendedores bloqueados ahora
          </h2>
          <BlockedSellers sellers={sellers} />
        </section>
        <section className="flex flex-col gap-3" aria-labelledby="requests-title">
          <h2 id="requests-title" className="text-lg font-semibold">
            Solicitudes
          </h2>
          <ExceptionsTable
            zoneLabel={zoneLabel}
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
        </section>
      </div>
    </>
  );
}
