import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, redirect } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getCreationGate } from "@/features/prospect-exceptions/services/creation-gate";
import { ProspectForm } from "@/features/prospects/components/prospect-form";
import { getProspectFormOptions } from "@/features/prospects/queries/get-prospect-form-options";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { formatTime } from "@/lib/utils/format";

export const metadata: Metadata = { title: "Nuevo prospecto" };

export default async function NewProspectPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "prospects:create")) forbidden();

  const gate = await getCreationGate(ctx);
  // Blocked sellers get the reason in a window over the list, never a dead-end page.
  if (gate.kind === "blocked") redirect("/prospects?blocked=1");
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
        {gate.kind === "exception" ? (
          <Alert className="max-w-4xl">
            <AlertTitle>Alta autorizada</AlertTitle>
            <AlertDescription>
              Tienes seguimientos vencidos, pero te autorizaron registrar 1 prospecto (válido hasta
              las {formatTime(gate.expiresAt)}).
            </AlertDescription>
          </Alert>
        ) : null}
        <Card className="max-w-4xl">
          <CardContent className="pt-6">
            <ProspectForm mode="create" options={options} currentUserId={ctx.userId} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
