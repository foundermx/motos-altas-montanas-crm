"use client";

import { Download, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";

import { useRouter } from "@/components/layout/navigation-progress";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { ACTION_GROUPS, ENTITY_TYPE_LABELS } from "../action-labels";
import type { ActivityEntityType } from "@/lib/audit/record-activity";
import { SYSTEM_ACTOR } from "../schemas/activity-filters-schema";

export type ActorOption = { id: string; name: string };

type Props = {
  /** Members the actor may filter by (already scoped server-side). */
  actors: ActorOption[];
  /** Shows the CSV download link (server re-checks `activity_log:export`). */
  canExport: boolean;
  /** Entity types the viewer's log can hold (a branch manager's never has tenant-level ones). */
  entityTypes: readonly ActivityEntityType[];
};

const ALL = "all";
const FILTER_KEYS = ["entityType", "action", "actorUserId", "from", "to", "q"] as const;

/** URL-driven filter bar: every control writes to the query string; the page re-queries server-side. */
export function ActivityFilters({ actors, canExport, entityTypes }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const entityType = searchParams.get("entityType") ?? "";
  const action = searchParams.get("action") ?? "";
  const actorUserId = searchParams.get("actorUserId") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const hasFilters = FILTER_KEYS.some((k) => Boolean(searchParams.get(k)));

  // Only actions the viewer's log can hold; with an entity type chosen, only its actions.
  const groups = ACTION_GROUPS.filter(
    (g) => entityTypes.includes(g.entityType) && (!entityType || g.entityType === entityType),
  );

  function update(patch: Record<string, string | null>) {
    const sp = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || v === ALL) sp.delete(k);
      else sp.set(k, v);
    }
    sp.delete("page");
    const q = sp.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }

  function clearAll() {
    router.replace(pathname);
  }

  return (
    <div className="filter-rail grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      <Select
        value={entityType || ALL}
        onValueChange={(v) => {
          // A type change invalidates an action of a different type.
          const keepAction = v !== ALL && action && !action.startsWith(entityKeyPrefix(v));
          update({ entityType: v, ...(keepAction ? { action: null } : {}) });
        }}
      >
        <SelectTrigger id="activity-entity-type" className="w-full" aria-label="Entidad">
          <SelectValue placeholder="Todas" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas las entidades</SelectItem>
          {entityTypes.map((t) => (
            <SelectItem key={t} value={t}>
              {ENTITY_TYPE_LABELS[t]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <Select value={action || ALL} onValueChange={(v) => update({ action: v })}>
        <SelectTrigger id="activity-action" className="w-full" aria-label="Acción">
          <SelectValue placeholder="Todas" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todas las acciones</SelectItem>
          {groups.map((g) => (
            <SelectGroup key={g.entityType}>
              <SelectLabel>{g.label}</SelectLabel>
              {g.actions.map((a) => (
                <SelectItem key={a.value} value={a.value}>
                  {a.label}
                </SelectItem>
              ))}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>

      <Select value={actorUserId || ALL} onValueChange={(v) => update({ actorUserId: v })}>
        <SelectTrigger id="activity-actor" className="w-full" aria-label="Usuario">
          <SelectValue placeholder="Todos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Todos los usuarios</SelectItem>
          <SelectItem value={SYSTEM_ACTOR}>Sistema</SelectItem>
          {actors.map((u) => (
            <SelectItem key={u.id} value={u.id}>
              {u.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <SearchInput placeholder="Buscar por entidad…" className="w-full" />

      <div className="flex min-w-0 items-center gap-2 pl-4">
        <Label htmlFor="activity-from" className="shrink-0 font-normal">
          Desde
        </Label>
        <Input
          id="activity-from"
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => update({ from: e.target.value })}
        />
      </div>

      <div className="flex min-w-0 items-center gap-2 pl-4">
        <Label htmlFor="activity-to" className="shrink-0 font-normal">
          Hasta
        </Label>
        <Input
          id="activity-to"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => update({ to: e.target.value })}
        />
      </div>

      <div className="flex items-center gap-1.5 sm:col-span-2">
        {hasFilters ? (
          <Button variant="ghost" className="h-10" onClick={clearAll}>
            <X />
            Limpiar
          </Button>
        ) : null}

        {canExport ? (
          <Button asChild variant="outline" className="ms-auto">
            <a href={`/api/activity/export?${searchParams.toString()}`}>
              <Download />
              Exportar CSV
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** `catalog_item` actions are prefixed `catalog.`, `pipeline_stage` actions `stage.`. */
function entityKeyPrefix(entityType: string): string {
  const group = ACTION_GROUPS.find((g) => g.entityType === entityType);
  const first = group?.actions[0]?.value ?? entityType;
  return `${first.split(".")[0]}.`;
}
