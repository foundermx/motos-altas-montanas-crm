import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { BrandLogo } from "@/components/shared/brand-logo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LoginForm } from "@/features/auth/components/login-form";
import { getSession } from "@/lib/auth/get-session";
import { branding } from "@/lib/branding";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect("/");

  return (
    <div className="flex flex-col items-center gap-6">
      <BrandLogo size={128} priority className="rounded-2xl shadow-sm" />
      <Card className="w-full">
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{branding.appName}</CardTitle>
          <CardDescription>Ingresa con tu cuenta para continuar.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </div>
  );
}
