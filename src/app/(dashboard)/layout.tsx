import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { IdleGuard } from "@/features/auth/components/idle-guard";
import { DraftOwnerProvider } from "@/hooks/use-draft";
import { TemperatureLabelsProvider } from "@/features/prospects/components/temperature-labels-provider";
import { resolveTemperatureLabels } from "@/features/prospects/prospect-labels";
import { tenantSessionIdleMinutes } from "@/lib/auth/session-idle";
import { countPendingDuplicateRequests } from "@/features/duplicate-requests/queries/list-duplicate-requests";
import { countPendingPhoneChanges } from "@/features/phone-changes/queries/list-phone-changes";
import { countPendingExceptions } from "@/features/prospect-exceptions/queries/list-exceptions";
import { can } from "@/lib/permissions/can";
import { getDataScope } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

/**
 * Authenticated app shell. Every page below this layout can call
 * `requireTenantContextOrRedirect()` again for free (request-memoized).
 */
export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();
  // A temporary password (set by a manager) must be replaced before using the app.
  if (ctx.user.mustChangePassword) redirect("/change-password");

  // Prospect exceptions, repeated clients and WhatsApp number changes: all answered in Autorizaciones.
  const canAuthorize = can(ctx, "prospects:authorize_exception");
  const [pendingExceptions, pendingDuplicates, pendingPhoneChanges] = await Promise.all([
    canAuthorize ? countPendingExceptions(ctx) : 0,
    canAuthorize ? countPendingDuplicateRequests(ctx) : 0,
    can(ctx, "users:approve_phone_change") ? countPendingPhoneChanges(ctx) : 0,
  ]);
  const pendingRequests = pendingExceptions + pendingDuplicates + pendingPhoneChanges;

  return (
    <TemperatureLabelsProvider
      labels={resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels)}
    >
      <IdleGuard idleMinutes={tenantSessionIdleMinutes(ctx.tenant.settings)} />
      {/* Icon rail: 44px items and a 52px logo with room around them. */}
      <SidebarProvider style={{ "--sidebar-width-icon": "4.25rem" } as React.CSSProperties}>
        <AppSidebar ctx={ctx} />
        {/* Room for the bar fixed at the bottom on phones (`MobileNav`, or the page's own). */}
        <SidebarInset className="min-w-0 max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]">
          <DraftOwnerProvider userId={ctx.userId}>{children}</DraftOwnerProvider>
        </SidebarInset>
        <MobileNav
          variant={
            can(ctx, "catalogs:manage")
              ? "admin"
              : getDataScope(ctx).kind === "tenant"
                ? "supervisor"
                : can(ctx, "users:view")
                  ? "manager"
                  : "seller"
          }
          canCreate={can(ctx, "prospects:create")}
          pendingRequests={pendingRequests}
        />
      </SidebarProvider>
    </TemperatureLabelsProvider>
  );
}
