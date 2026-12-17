import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChangePasswordForm } from "@/features/profile/components/change-password-form";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Cambia tu contraseña" };

/** First sign-in with a password someone else typed: it must be replaced before anything else. */
export default async function ChangePasswordPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!ctx.user.mustChangePassword) redirect("/");

  return (
    <div className="flex min-h-svh items-center justify-center bg-(image:--shell) px-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Cambia tu contraseña</CardTitle>
          <CardDescription>
            Entraste con una contraseña temporal. Escríbela como contraseña actual y elige una nueva
            solo tuya para continuar.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm doneHref="/" />
        </CardContent>
      </Card>
    </div>
  );
}
