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
    <Button asChild variant="outline" className={cn("ms-auto", className)}>
      <a href={qs ? `${path}?${qs}` : path}>
        <Download />
        {/* Next to the page's main button on a phone there is no room for both words. */}
        <span>
          <span className="max-sm:sr-only">Exportar </span>CSV
        </span>
      </a>
    </Button>
  );
}
