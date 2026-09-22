import { AppSidebar } from "@/components/layout/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { ForcePasswordChangeDialog } from "@/features/profile/components/force-password-change-dialog";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

/**
 * Authenticated app shell. Every page below this layout can call
 * `requireTenantContextOrRedirect()` again for free (request-memoized).
 * Users still on an admin-chosen (generic) password get a blocking modal to pick their own.
 */
export default async function DashboardLayout({ children }: LayoutProps<"/">) {
  const ctx = await requireTenantContextOrRedirect();

  return (
    <SidebarProvider>
      <AppSidebar ctx={ctx} />
      <SidebarInset className="min-w-0">{children}</SidebarInset>
      {ctx.user.mustChangePassword ? <ForcePasswordChangeDialog /> : null}
    </SidebarProvider>
  );
}
