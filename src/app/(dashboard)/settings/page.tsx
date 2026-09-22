import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TenantSettingsForm } from "@/features/tenants/components/tenant-settings-form";
import { tenantActivityRetentionMonths } from "@/lib/audit/retention";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Configuración" };

export default async function SettingsPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "tenant:settings")) forbidden();

  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader title="Configuración" description="Datos generales de la organización." />
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Organización</CardTitle>
            <CardDescription>
              Nombre, zona horaria y moneda usados en toda la aplicación, y cuánto tiempo se
              conserva la actividad operativa en la bitácora.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <TenantSettingsForm
              tenant={{
                name: ctx.tenant.name,
                slug: ctx.tenant.slug,
                timezone: ctx.tenant.settings.timezone ?? "America/Mexico_City",
                currency: ctx.tenant.settings.currency ?? "MXN",
                activityRetentionMonths: tenantActivityRetentionMonths(ctx.tenant.settings),
              }}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
