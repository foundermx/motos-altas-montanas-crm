import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { PhoneChangesTable } from "@/features/phone-changes/components/phone-changes-table";
import { listPhoneChanges } from "@/features/phone-changes/queries/list-phone-changes";
import { BlockedSellers } from "@/features/prospect-exceptions/components/blocked-sellers";
import {
  ExceptionHistory,
  PendingExceptions,
} from "@/features/prospect-exceptions/components/exception-lists";
import { listBlockedSellers } from "@/features/prospect-exceptions/queries/list-blocked-sellers";
import { listProspectExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Autorizaciones" };

export default async function AuthorizationsPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:authorize_exception")) forbidden();

  const canPhoneChanges = can(ctx, "users:approve_phone_change");
  const [sellers, rows, phoneChanges] = await Promise.all([
    listBlockedSellers(ctx),
    listProspectExceptions(ctx),
    canPhoneChanges ? listPhoneChanges(ctx) : [],
  ]);
  const pending = rows.filter((r) => r.status === "pending");
  const history = rows.filter((r) => r.status !== "pending");

  return (
    <>
      <AppHeader title="Autorizaciones" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader description="Un vendedor con seguimientos vencidos no puede registrar prospectos hasta completarlos. Una autorización vale para 1 alta y vence al final del día." />
        <Section id="requests-title" title="Pendientes" count={pending.length}>
          <PendingExceptions items={pending} />
        </Section>
        <Section id="blocked-title" title="Vendedores bloqueados ahora" count={sellers.length}>
          <BlockedSellers sellers={sellers} />
        </Section>
        <Section id="history-title" title="Historial">
          <ExceptionHistory items={history} now={new Date()} />
        </Section>
        {canPhoneChanges ? (
          <Section
            id="phone-changes-title"
            title="Cambios de WhatsApp"
            count={phoneChanges.filter((r) => r.status === "pending").length}
          >
            <p className="text-muted-foreground -mt-1 px-5">
              Un vendedor captura su número una sola vez; para cambiarlo lo pide aquí. Al aprobarlo,
              el número nuevo reemplaza al actual.
            </p>
            <PhoneChangesTable
              rows={phoneChanges.map((r) => ({
                id: r.id,
                status: r.status,
                requesterName: r.requesterName,
                branchName: r.branchName,
                previousPhone: r.previousPhone,
                requestedPhone: r.requestedPhone,
                reason: r.reason,
                createdAt: r.createdAt.toISOString(),
                decidedByName: r.decidedByName,
                decidedAt: r.decidedAt?.toISOString() ?? null,
              }))}
            />
          </Section>
        ) : null}
      </div>
    </>
  );
}

function Section({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby={id}>
      <h2 id={id} className="px-5 text-lg font-semibold">
        {title}
        {count ? (
          <span className="text-muted-foreground font-normal tabular-nums"> ({count})</span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}
