import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

// Placeholder until the dashboard feature (M07) is implemented.
export default async function DashboardPage() {
  const ctx = await requireTenantContextOrRedirect();
  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
        <PageHeader title="Dashboard" description={`Bienvenido, ${ctx.user.name}`} />
      </div>
    </>
  );
}
