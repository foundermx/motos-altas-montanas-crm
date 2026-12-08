import { House, RouteOff } from "lucide-react";
import Link from "next/link";

import { StatusScreen } from "@/components/shared/status-screen";
import { Button } from "@/components/ui/button";

/**
 * Root 404: unmatched URLs and every `notFound()` (including records outside the user's scope,
 * which are reported as not found on purpose).
 */
export default function NotFound() {
  return (
    <StatusScreen
      icon={RouteOff}
      code="Error 404"
      title="Página no encontrada"
      description="La dirección no existe, el registro ya no está disponible o no tienes acceso a él."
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
