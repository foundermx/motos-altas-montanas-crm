import { House, ShieldX } from "lucide-react";
import Link from "next/link";

import { StatusScreen } from "@/components/shared/status-screen";
import { Button } from "@/components/ui/button";

/** Root 403: every `forbidden()` (the role lacks the permission for the page). */
export default function Forbidden() {
  return (
    <StatusScreen
      icon={ShieldX}
      code="Error 403"
      title="No tienes permiso para ver esta página"
      description="Si crees que deberías tener acceso, pide a un administrador que revise tu rol."
    >
      <Button asChild className="w-full">
        <Link href="/">
          <House data-icon="inline-start" />
          Ir al inicio
        </Link>
      </Button>
    </StatusScreen>
  );
}
