"use client";

import { Download, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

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

import { ACTION_GROUPS, ACTIVITY_ENTITY_TYPES, ENTITY_TYPE_LABELS } from "../action-labels";
import { SYSTEM_ACTOR } from "../schemas/activity-filters-schema";

export type ActorOption = { id: string; name: string };

type Props = {
  /** Members the actor may filter by (already scoped server-side). */
  actors: ActorOption[];
  /** Shows the CSV download link (server re-checks `activity_log:export`). */
  canExport: boolean;
};

const ALL = "all";
const FILTER_KEYS = ["entityType", "action", "actorUserId", "from", "to", "q"] as const;

/** URL-driven filter bar: every control writes to the query string; the page re-queries server-side. */
export function ActivityFilters({ actors, canExport }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const entityType = searchParams.get("entityType") ?? "";
  const action = searchParams.get("action") ?? "";
  const actorUserId = searchParams.get("actorUserId") ?? "";
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const hasFilters = FILTER_KEYS.some((k) => Boolean(searchParams.get(k)));

  // When an entity type is chosen only its actions are offered.
  const groups = entityType
    ? ACTION_GROUPS.filter((g) => g.entityType === entityType)
    : ACTION_GROUPS;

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
    <div className="flex flex-wrap items-end gap-2">
      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
        <Label htmlFor="activity-entity-type" className="text-xs">
          Entidad
        </Label>
        <Select
          value={entityType || ALL}
          onValueChange={(v) => {
            // A type change invalidates an action of a different type.
            const keepAction = v !== ALL && action && !action.startsWith(entityKeyPrefix(v));
            update({ entityType: v, ...(keepAction ? { action: null } : {}) });
          }}
        >
          <SelectTrigger id="activity-entity-type" className="w-full sm:w-44" aria-label="Entidad">
            <SelectValue placeholder="Todas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todas las entidades</SelectItem>
            {ACTIVITY_ENTITY_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {ENTITY_TYPE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
        <Label htmlFor="activity-action" className="text-xs">
          Acción
        </Label>
        <Select value={action || ALL} onValueChange={(v) => update({ action: v })}>
          <SelectTrigger id="activity-action" className="w-full sm:w-48" aria-label="Acción">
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
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
        <Label htmlFor="activity-actor" className="text-xs">
          Usuario
        </Label>
        <Select value={actorUserId || ALL} onValueChange={(v) => update({ actorUserId: v })}>
          <SelectTrigger id="activity-actor" className="w-full sm:w-44" aria-label="Usuario">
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
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
        <Label htmlFor="activity-from" className="text-xs">
          Desde
        </Label>
        <Input
          id="activity-from"
          type="date"
          value={from}
          max={to || undefined}
          onChange={(e) => update({ from: e.target.value })}
          className="w-full sm:w-36"
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-none">
        <Label htmlFor="activity-to" className="text-xs">
          Hasta
        </Label>
        <Input
          id="activity-to"
          type="date"
          value={to}
          min={from || undefined}
          onChange={(e) => update({ to: e.target.value })}
          className="w-full sm:w-36"
        />
      </div>

      <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
        <span className="text-xs leading-none font-medium">Buscar</span>
        <SearchInput placeholder="Buscar por entidad…" className="w-full sm:w-48" />
      </div>

      {hasFilters ? (
        <Button variant="ghost" size="sm" onClick={clearAll}>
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
  );
}

/** `catalog_item` actions are prefixed `catalog.`, `pipeline_stage` actions `stage.`. */
function entityKeyPrefix(entityType: string): string {
  const group = ACTION_GROUPS.find((g) => g.entityType === entityType);
  const first = group?.actions[0]?.value ?? entityType;
  return `${first.split(".")[0]}.`;
}
