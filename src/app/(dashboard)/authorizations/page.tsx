import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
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

  const [sellers, rows] = await Promise.all([listBlockedSellers(ctx), listProspectExceptions(ctx)]);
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
