import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function Forbidden() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-muted-foreground text-sm">403</p>
      <h1 className="text-xl font-semibold">No tienes permiso para ver esta página</h1>
      <p className="text-muted-foreground max-w-md text-sm">
        Si crees que deberías tener acceso, pide a un administrador que revise tu rol.
      </p>
      <Button asChild variant="outline">
        <Link href="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}
