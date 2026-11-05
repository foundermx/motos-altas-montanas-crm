import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-(image:--shell) px-4 text-center [--muted-foreground:var(--panel-muted-foreground)]">
      <p className="text-muted-foreground text-sm">404</p>
      <h1 className="text-xl font-semibold">Página no encontrada</h1>
      <Button asChild variant="outline">
        <Link href="/">Ir al inicio</Link>
      </Button>
    </div>
  );
}
