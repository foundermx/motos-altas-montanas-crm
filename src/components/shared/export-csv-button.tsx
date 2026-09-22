"use client";

import { Download } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Downloads the current list as CSV: links to `path` carrying the page's current filters
 * (search params). Render it only when the viewer may export (server-derived `canExport`);
 * the route re-checks the permission, so the button is UX only.
 */
export function ExportCsvButton({ path, className }: { path: string; className?: string }) {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();
  return (
    <Button asChild variant="outline" size="sm" className={cn("ms-auto", className)}>
      <a href={qs ? `${path}?${qs}` : path}>
        <Download />
        Exportar CSV
      </a>
    </Button>
  );
}
