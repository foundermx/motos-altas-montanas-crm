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

  return (
    <TemperatureLabelsProvider
      labels={resolveTemperatureLabels(ctx.tenant.settings.temperatureLabels)}
    >
      <IdleGuard idleMinutes={tenantSessionIdleMinutes(ctx.tenant.settings)} />
      <SidebarProvider>
        <AppSidebar ctx={ctx} />
        <SidebarInset className="min-w-0">{children}</SidebarInset>
      </SidebarProvider>
    </TemperatureLabelsProvider>
  );
}
