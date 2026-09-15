"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <h2 className="text-lg font-semibold">Algo salió mal</h2>
      <p className="text-muted-foreground max-w-md text-sm">
        Ocurrió un error inesperado. Intenta de nuevo; si persiste, contacta al administrador.
        {error.digest ? ` (ref: ${error.digest})` : null}
      </p>
      <Button onClick={() => reset()}>Reintentar</Button>
    </div>
  );
}
