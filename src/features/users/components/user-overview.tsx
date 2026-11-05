import { Building2, Plus, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";

import { StatCard } from "@/components/shared/stat-card";
import { Avatar, AvatarBadge, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card, CardContent } from "@/components/ui/card";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import { formatPercent, initials } from "@/lib/utils/format";

import type { UserStats } from "../queries/list-users";
import { UserCreateButton } from "./user-create-sheet";
import type { UserRow } from "./user-table";

export function UserStatCards({ stats, branchCount }: { stats: UserStats; branchCount: number }) {
  const activePct = stats.total > 0 ? (stats.active / stats.total) * 100 : 0;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <StatCard
        label="Usuarios totales"
        value={stats.total}
        hint="Miembros en la organización"
        icon={<Users />}
      />
      <StatCard
        label="Usuarios activos"
        value={stats.active}
        hint={`${formatPercent(activePct, 0)} activos`}
        icon={<span className="bg-success size-4 rounded-full" />}
        tone="green"
      />
      <StatCard
        label="Sucursales"
        value={branchCount}
        hint="Sucursales activas"
        icon={<Building2 />}
        tone="gray"
      />
      <StatCard
        label="Roles"
        value={stats.roles}
        hint="Roles asignados"
        icon={<ShieldCheck />}
        tone="violet"
      />
    </div>
  );
}

type GridProps = {
  rows: UserRow[];
  canCreate: boolean;
  assignableRoles: Role[];
  branches: BranchOption[];
};

/** Visual summary of the current page of the list (same rows and filters as the table).
 * Hidden on phones, where it would only repeat the list above it. */
export function UserCardGrid({ rows, canCreate, assignableRoles, branches }: GridProps) {
  if (rows.length === 0) return null;

  return (
    <div className="hidden gap-4 sm:grid sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {rows.map((r) => (
        <Card key={r.membershipId} className={r.isActive ? undefined : "opacity-60"}>
          <CardContent className="flex flex-col items-center gap-3 text-center">
            <Avatar size="lg" className="data-[size=lg]:size-16">
              {r.image ? <AvatarImage src={r.image} alt={r.name} /> : null}
              <AvatarFallback className="text-xl">{initials(r.name)}</AvatarFallback>
              <AvatarBadge
                className={cn(
                  "right-1 bottom-1",
                  r.isActive ? "bg-success" : "bg-muted-foreground",
                )}
              >
                <span className="sr-only">{r.isActive ? "Activa" : "Inactiva"}</span>
              </AvatarBadge>
            </Avatar>
            <div className="w-full min-w-0">
              <p className="truncate text-lg font-medium">
                <Link href={`/users/${r.membershipId}`} className="hover:underline">
                  {r.name}
                </Link>
                {r.isSelf ? <span className="text-muted-foreground font-normal"> (tú)</span> : null}
              </p>
              <p className="text-muted-foreground truncate text-sm">{ROLE_LABELS[r.role]}</p>
            </div>
          </CardContent>
        </Card>
      ))}
      {canCreate ? (
        // Mouse shortcut for the header button: kept out of the tab order and the a11y tree
        // so keyboard and screen-reader users get a single "Nuevo usuario" control.
        <UserCreateButton
          assignableRoles={assignableRoles}
          branches={branches}
          variant="outline"
          aria-hidden
          tabIndex={-1}
          className="text-muted-foreground h-auto min-h-36 flex-col gap-2 rounded-2xl border-dashed"
        >
          <Plus className="size-6" />
          Nuevo usuario
        </UserCreateButton>
      ) : null}
    </div>
  );
}
