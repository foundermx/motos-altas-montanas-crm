import { ArrowRight, Lock, ShieldCheck, UserX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { listBlockedSellers } from "@/features/prospect-exceptions/queries/list-blocked-sellers";
import { countPendingDuplicateRequests } from "@/features/duplicate-requests/queries/list-duplicate-requests";
import { countPendingPhoneChanges } from "@/features/phone-changes/queries/list-phone-changes";
import { countPendingExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { countUnassignedProspects } from "@/features/prospects/queries/count-unassigned-prospects";
import { UNASSIGNED } from "@/features/prospects/schemas/prospect-filters-schema";
import type { UserOption } from "@/features/users/queries/get-assignable-users";
import { can } from "@/lib/permissions/can";
import type { TenantContext } from "@/lib/tenant/types";

import { getSellerPerformance } from "../queries/get-team-performance";
import type { DashboardFilters } from "../schemas/dashboard-filters-schema";
import { SellerPerformanceTable } from "./seller-performance-table";

type Props = {
  ctx: TenantContext;
  filters: DashboardFilters;
  /** Every active seller in the actor's scope: all of them get a row, even at zero. */
  sellers: UserOption[];
  periodLabel: string;
  filterBar: ReactNode;
  suspenseKey: string;
};

/** Manager's home: what waits for an answer first, then how every seller is doing. */
export function TeamToday({ ctx, filters, sellers, periodLabel, filterBar, suspenseKey }: Props) {
  return (
    <>
      <Suspense fallback={<Skeleton className="h-20 w-full rounded-2xl" />}>
        <TeamAlerts ctx={ctx} />
      </Suspense>
      {filterBar}
      <Suspense
        key={`team-${suspenseKey}`}
        fallback={<Skeleton className="h-72 w-full rounded-2xl" />}
      >
        <TeamPerformance ctx={ctx} filters={filters} sellers={sellers} periodLabel={periodLabel} />
      </Suspense>
    </>
  );
}

async function TeamPerformance({
  ctx,
  filters,
  sellers,
  periodLabel,
}: Pick<Props, "ctx" | "filters" | "sellers" | "periodLabel">) {
  const { rows, others } = await getSellerPerformance(ctx, filters, sellers);
  return <SellerPerformanceTable rows={rows} others={others} periodLabel={periodLabel} />;
}

async function TeamAlerts({ ctx }: { ctx: TenantContext }) {
  const canAuthorize = can(ctx, "prospects:authorize_exception");
  const [pendingExceptions, pendingDuplicates, pendingPhoneChanges, blockedSellers, unassigned] =
    await Promise.all([
      canAuthorize ? countPendingExceptions(ctx) : 0,
      canAuthorize ? countPendingDuplicateRequests(ctx) : 0,
      can(ctx, "users:approve_phone_change") ? countPendingPhoneChanges(ctx) : 0,
      canAuthorize ? listBlockedSellers(ctx) : [],
      can(ctx, "prospects:assign") ? countUnassignedProspects(ctx) : 0,
    ]);
  const pending = pendingExceptions + pendingDuplicates + pendingPhoneChanges;
  const blocked = blockedSellers.length;
  const alerts: { icon: LucideIcon; count: number; text: string; action: string; href: string }[] =
    [
      {
        icon: ShieldCheck,
        count: pending,
        text: pending === 1 ? "solicitud pendiente" : "solicitudes pendientes",
        action: "Responder",
        href: "/authorizations",
      },
      {
        icon: UserX,
        count: unassigned,
        text: unassigned === 1 ? "prospecto sin vendedor" : "prospectos sin vendedor",
        action: "Asignar",
        href: `/prospects?assignedUserId=${UNASSIGNED}`,
      },
      {
        icon: Lock,
        count: blocked,
        text: blocked === 1 ? "vendedor bloqueado" : "vendedores bloqueados",
        action: "Ver vencidos",
        href: "/authorizations",
      },
    ].filter((a) => a.count > 0);

  if (alerts.length === 0) {
    return (
      <p className="text-muted-foreground bg-card rounded-2xl border px-5 py-4">
        Todo en orden: sin solicitudes, prospectos sin vendedor ni vendedores bloqueados.
      </p>
    );
  }
  return (
    <ul
      className="grid gap-3 md:auto-cols-fr md:grid-flow-col"
      aria-label="Avisos"
      data-testid="team-alerts"
    >
      {alerts.map(({ icon: Icon, ...a }) => (
        <li key={a.text}>
          <Link
            href={a.href}
            className="bg-card hover:bg-accent/40 focus-visible:ring-ring flex h-full items-center gap-3 rounded-2xl border px-5 py-4 transition-colors outline-none focus-visible:ring-2"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-(--tint) text-(--primary-text)">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-bold tabular-nums">{a.count}</span> {a.text}
              <span className="text-muted-foreground block text-sm">{a.action}</span>
            </span>
            <ArrowRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  );
}
