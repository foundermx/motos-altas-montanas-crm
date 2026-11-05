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
      <BrandLogo size={144} priority />
      <Card className="w-full rounded-3xl">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">{branding.appName}</CardTitle>
          <CardDescription>Ingresa con tu cuenta para continuar.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </div>
  );
}
