"use client";

import { Users } from "lucide-react";
import Link from "next/link";

import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import { formatDate, formatDateTime, formatRelative } from "@/lib/utils/format";

import { MemberActions, type MemberActionOptions, type UserRow } from "./member-actions";
import { UserCreateButton } from "./user-create-sheet";

type Props = {
  rows: UserRow[];
  total: number;
  page: number;
  pageSize: number;
  hasFilters: boolean;
  /** Only when the actor sees more than one branch. */
  showBranch: boolean;
  canCreate: boolean;
} & MemberActionOptions;

export function UserTable({
  rows,
  total,
  page,
  pageSize,
  hasFilters,
  showBranch,
  canCreate,
  assignableRoles,
  branches,
  transferCandidates,
}: Props) {
  const showActions = rows.some((r) => r.canEdit || r.canToggle || r.canResetPassword);
  const options = { assignableRoles, branches, transferCandidates };

  return (
    <>
      {rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title={hasFilters ? "Sin resultados" : "Sin usuarios"}
          description={
            hasFilters
              ? "Ningún usuario coincide con los filtros aplicados."
              : "Crea el primer usuario para que tu equipo pueda entrar al CRM."
          }
          action={
            canCreate && !hasFilters ? (
              <UserCreateButton assignableRoles={assignableRoles} branches={branches} />
            ) : undefined
          }
        />
      ) : (
        <>
          <DataTableShell>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead className="hidden @min-[36rem]:table-cell">Rol</TableHead>
                  {showBranch ? (
                    <TableHead className="hidden @min-[48rem]:table-cell">Sucursal</TableHead>
                  ) : null}
                  <TableHead className="text-right">
                    <span className="@max-[36rem]:sr-only">Prospectos </span>
                    <span className="@max-[36rem]:capitalize">activos</span>
                  </TableHead>
                  <TableHead className="hidden @min-[36rem]:table-cell">Último acceso</TableHead>
                  <TableHead className="hidden @min-[36rem]:table-cell">Estado</TableHead>
                  {showActions ? <TableHead className="text-right">Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.membershipId} className={r.isActive ? undefined : "opacity-60"}>
                    <TableCell className="max-w-64 whitespace-normal @max-[36rem]:w-full @max-[36rem]:max-w-0">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          name={r.name}
                          image={r.image}
                          className="size-10 *:data-[slot=avatar-fallback]:text-sm @max-[28rem]:hidden"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            <Link href={`/users/${r.membershipId}`} className="hover:underline">
                              {r.name}
                            </Link>
                            {r.isSelf ? (
                              <span className="text-muted-foreground ml-1 text-sm">(tú)</span>
                            ) : null}
                          </div>
                          <div className="text-muted-foreground truncate text-sm">
                            {r.email}
                            <span className="block @min-[36rem]:hidden">
                              {ROLE_LABELS[r.role]}
                              {r.isActive ? "" : " · Inactiva"} · Acceso:{" "}
                              {r.lastSeenAt ? formatRelative(r.lastSeenAt) : "sin registro"}
                            </span>
                            {r.deactivation ? (
                              <span className="block">
                                Dado de baja el {formatDate(r.deactivation.at)}
                                {r.deactivation.to ? `, cartera pasada a ${r.deactivation.to}` : ""}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden @min-[36rem]:table-cell">
                      {ROLE_LABELS[r.role]}
                    </TableCell>
                    {showBranch ? (
                      <TableCell className="hidden @min-[48rem]:table-cell">
                        {r.branchName ?? "—"}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-right tabular-nums">
                      {r.activeProspectCount > 0 ? (
                        <Link
                          href={`/prospects?assignedUserId=${encodeURIComponent(r.userId)}&open=1`}
                          className="font-medium hover:underline"
                          aria-label={`${r.activeProspectCount} prospectos activos de ${r.name}`}
                        >
                          {r.activeProspectCount}
                        </Link>
                      ) : (
                        0
                      )}
                    </TableCell>
                    <TableCell
                      className="text-muted-foreground hidden @min-[36rem]:table-cell"
                      title={r.lastSeenAt ? formatDateTime(r.lastSeenAt) : undefined}
                    >
                      {r.lastSeenAt ? formatRelative(r.lastSeenAt) : "Sin registro"}
                    </TableCell>
                    <TableCell className="hidden @min-[36rem]:table-cell">
                      <Badge variant="outline" className="gap-1.5">
                        <span
                          className={cn(
                            "size-2 rounded-full",
                            r.isActive ? "bg-success" : "bg-muted-foreground",
                          )}
                          aria-hidden
                        />
                        {r.isActive ? "Activa" : "Inactiva"}
                      </Badge>
                    </TableCell>
                    {showActions ? (
                      <TableCell className="text-right">
                        <MemberActions user={r} {...options} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </DataTableShell>
          <PaginationControls
            page={page}
            pageSize={pageSize}
            total={total}
            itemLabel={["usuario", "usuarios"]}
          />
        </>
      )}
    </>
  );
}
