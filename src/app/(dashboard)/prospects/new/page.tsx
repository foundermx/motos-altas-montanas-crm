import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ProspectForm } from "@/features/prospects/components/prospect-form";
import { getProspectFormOptions } from "@/features/prospects/queries/get-prospect-form-options";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Nuevo prospecto" };

export default async function NewProspectPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:create")) forbidden();

  const options = await getProspectFormOptions(ctx);

  return (
    <>
      <AppHeader>
        <Button asChild variant="ghost" size="sm">
          <Link href="/prospects">
            <ChevronLeft />
            Prospectos
          </Link>
        </Button>
      </AppHeader>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title="Nuevo prospecto"
          description="Captura los datos de contacto e interés comercial."
        />
        <Card className="max-w-4xl">
          <CardContent className="pt-6">
            <ProspectForm mode="create" options={options} currentUserId={ctx.userId} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
