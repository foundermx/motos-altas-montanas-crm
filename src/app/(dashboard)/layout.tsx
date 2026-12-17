import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/layout/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { IdleGuard } from "@/features/auth/components/idle-guard";
import { TemperatureLabelsProvider } from "@/features/prospects/components/temperature-labels-provider";
import { resolveTemperatureLabels } from "@/features/prospects/prospect-labels";
import { tenantSessionIdleMinutes } from "@/lib/auth/session-idle";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

/**
 * Authenticated app shell. Every page below this layout can call
 * `requireTenantContextOrRedirect()` again for free (request-memoized).
 */
export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();
  // A temporary password (set by a manager) must be replaced before using the app.
  if (ctx.user.mustChangePassword) redirect("/change-password");

  return (
    <TemperatureLabelsProvider
      labels={resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels)}
    >
      <IdleGuard idleMinutes={tenantSessionIdleMinutes(ctx.tenant.settings)} />
      {/* Icon rail: 12px of window frame + 68px for 44px items and a 52px logo with room around them. */}
      <SidebarProvider style={{ "--sidebar-width-icon": "5rem" } as React.CSSProperties}>
        <AppSidebar ctx={ctx} />
        <SidebarInset className="min-w-0 md:p-3 lg:pl-0">{children}</SidebarInset>
        <div aria-hidden className="app-frame hidden md:block" />
      </SidebarProvider>
    </TemperatureLabelsProvider>
  );
}
