import type { Metadata } from "next";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { signOut } from "@/features/auth/actions/sign-out";

export const metadata: Metadata = { title: "Sin acceso" };

export default function NoAccessPage() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-(image:--shell) px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Sin acceso</CardTitle>
          <CardDescription>
            Tu cuenta existe pero no pertenece a ninguna organización activa. Pide a un
            administrador que te dé acceso.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={signOut}>
            <Button type="submit" variant="outline" className="w-full">
              Cerrar sesión
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
