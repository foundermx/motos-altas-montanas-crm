"use client";

import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { OptionSelect } from "@/components/shared/option-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CatalogType } from "@/db/schema/catalogs";

import { CATALOG_TYPE_LABELS, CATALOG_TYPES } from "../catalog-type-labels";

export type CatalogTab = "stages" | "temperatures" | CatalogType;

/** URL-driven tab strip (?tab=). Content is rendered by the page (server) for the active tab. */
export function CatalogTabs({
  active,
  children,
}: {
  active: CatalogTab;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function onChange(next: string) {
    const sp = new URLSearchParams(searchParams.toString());
    if (next === "stages") sp.delete("tab");
    else sp.set("tab", next);
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  return (
    <Tabs value={active} onValueChange={onChange} className="gap-4">
      {/* Eight names don't fit a phone: a select there, wrapped tabs from tablet up. */}
      <div className="md:hidden">
        <OptionSelect
          ariaLabel="Catálogo"
          value={active}
          onChange={onChange}
          options={[
            { value: "stages", label: "Etapas del pipeline" },
            { value: "temperatures", label: "Temperaturas" },
            ...CATALOG_TYPES.map((t) => ({ value: t, label: CATALOG_TYPE_LABELS[t] })),
          ]}
        />
      </div>
      <div className="max-md:hidden">
        <TabsList className="flex-wrap justify-start [&_[data-slot=tabs-trigger]]:flex-none [&_[data-slot=tabs-trigger]]:px-3.5 [&_[data-slot=tabs-trigger]]:text-[0.9375rem]">
          <TabsTrigger value="stages">Etapas del pipeline</TabsTrigger>
          <TabsTrigger value="temperatures">Temperaturas</TabsTrigger>
          {CATALOG_TYPES.map((t) => (
            <TabsTrigger key={t} value={t}>
              {CATALOG_TYPE_LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {children}
    </Tabs>
  );
}
