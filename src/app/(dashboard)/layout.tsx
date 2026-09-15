import { AppSidebar } from "@/components/layout/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

/**
 * Authenticated app shell. Every page below this layout can call
 * `requireTenantContextOrRedirect()` again for free (request-memoized).
 */
export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();

  return (
    <SidebarProvider>
      <AppSidebar ctx={ctx} />
      <SidebarInset className="min-w-0">{children}</SidebarInset>
    </SidebarProvider>
  );
}
