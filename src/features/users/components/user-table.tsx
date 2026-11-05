"use client";

import { KeyRound, MoreHorizontal, Pencil, Power, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PaginationControls } from "@/components/shared/pagination-controls";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { BranchOption } from "@/features/branches/queries/get-branches";
import { ROLE_LABELS, type Role } from "@/lib/permissions/roles";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/utils/format";

import { setMembershipActive } from "../actions/set-membership-active";
import type { UserListItem } from "../queries/list-users";
import { DeactivateUserDialog, type TransferCandidate } from "./deactivate-user-dialog";
import { MembershipEditSheet, type MembershipEditData } from "./membership-edit-sheet";
import { ResetPasswordDialog, type ResetPasswordTarget } from "./reset-password-dialog";
import { UserCreateButton } from "./user-create-sheet";

/** Row + UI capabilities computed server-side with the same rules the actions enforce. */
export type UserRow = UserListItem & {
  isSelf: boolean;
  canEdit: boolean;
  canToggle: boolean;
  canResetPassword: boolean;
};

type Props = {
  rows: UserRow[];
  total: number;
  page: number;
  pageSize: number;
  hasFilters: boolean;
  canCreate: boolean;
  assignableRoles: Role[];
  branches: BranchOption[];
  /** Active members who can receive the work of someone being deactivated. */
  transferCandidates: TransferCandidate[];
};

export function UserTable({
  rows,
  total,
  page,
  pageSize,
  hasFilters,
  canCreate,
  assignableRoles,
  branches,
  transferCandidates,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<MembershipEditData | null>(null);
  const [resetting, setResetting] = useState<ResetPasswordTarget | null>(null);
  const [toggling, setToggling] = useState<UserRow | null>(null);

  const showActions = rows.some((r) => r.canEdit || r.canToggle || r.canResetPassword);

  function openEdit(r: UserRow) {
    setEditing({
      id: r.membershipId,
      name: r.name,
      email: r.email,
      role: r.role,
      branchId: r.branchId,
      branchName: r.branchName,
      whatsappPhone: r.whatsappPhone,
      isSelf: r.isSelf,
    });
  }

  function confirmToggle(transferToUserId: string | null = null) {
    if (!toggling) return;
    const target = toggling;
    startTransition(async () => {
      const result = await setMembershipActive({
        id: target.membershipId,
        isActive: !target.isActive,
        transferToUserId,
      });
      if (result.status === "error") {
        toast.error(result.error.message);
        return;
      }
      const moved = result.data.transferredProspects + result.data.transferredFollowUps;
      toast.success(
        target.isActive
          ? moved > 0
            ? `Usuario dado de baja; se transfirieron ${result.data.transferredProspects} prospecto(s) y ${result.data.transferredFollowUps} seguimiento(s)`
            : "Usuario dado de baja"
          : "Usuario activado",
      );
      router.refresh();
      setToggling(null);
    });
  }

  const toggleDescription = toggling
    ? toggling.isActive
      ? `${toggling.name} perderá el acceso de inmediato (se cierran sus sesiones). ${
          toggling.assignedProspectCount === 0
            ? "No tiene prospectos asignados."
            : toggling.assignedProspectCount === 1
              ? "Tiene 1 prospecto asignado; seguirá asignado y visible para los gerentes hasta que lo reasignes."
              : `Tiene ${toggling.assignedProspectCount} prospectos asignados; seguirán asignados y visibles para los gerentes hasta que los reasignes.`
        }`
      : `${toggling.name} volverá a tener acceso con su rol y sucursal actuales.`
    : undefined;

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
                  <TableHead className="hidden md:table-cell">Correo</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Sucursal</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="hidden min-[1400px]:table-cell">Alta</TableHead>
                  {showActions ? <TableHead className="text-right">Acciones</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.membershipId} className={r.isActive ? undefined : "opacity-60"}>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar
                          name={r.name}
                          image={r.image}
                          className="size-10 *:data-[slot=avatar-fallback]:text-sm"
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
                          <div className="text-muted-foreground truncate text-sm md:hidden">
                            {r.email}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground hidden md:table-cell">
                      {r.email}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{ROLE_LABELS[r.role]}</TableCell>
                    <TableCell>{r.branchName ?? "—"}</TableCell>
                    <TableCell>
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
                    <TableCell className="text-muted-foreground hidden whitespace-nowrap min-[1400px]:table-cell">
                      {formatDate(r.createdAt)}
                    </TableCell>
                    {showActions ? (
                      <TableCell className="text-right">
                        {r.canEdit || r.canToggle || r.canResetPassword ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon-sm" aria-label="Acciones">
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {r.canEdit ? (
                                <DropdownMenuItem onSelect={() => openEdit(r)}>
                                  <Pencil />
                                  Editar
                                </DropdownMenuItem>
                              ) : null}
                              {r.canResetPassword ? (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    setResetting({
                                      id: r.membershipId,
                                      name: r.name,
                                      email: r.email,
                                      isSelf: r.isSelf,
                                    })
                                  }
                                >
                                  <KeyRound />
                                  Restablecer contraseña
                                </DropdownMenuItem>
                              ) : null}
                              {r.canToggle ? (
                                <>
                                  {r.canEdit || r.canResetPassword ? (
                                    <DropdownMenuSeparator />
                                  ) : null}
                                  <DropdownMenuItem
                                    onSelect={() => setToggling(r)}
                                    variant={r.isActive ? "destructive" : "default"}
                                  >
                                    <Power />
                                    {r.isActive ? "Desactivar" : "Activar"}
                                  </DropdownMenuItem>
                                </>
                              ) : null}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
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

      <MembershipEditSheet
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
        membership={editing}
        assignableRoles={assignableRoles}
        branches={branches}
      />
      <ResetPasswordDialog
        open={Boolean(resetting)}
        onOpenChange={(o) => !o && setResetting(null)}
        target={resetting}
      />
      <DeactivateUserDialog
        target={toggling?.isActive ? toggling : null}
        candidates={transferCandidates}
        pending={pending}
        onOpenChange={(o) => !o && setToggling(null)}
        onConfirm={(to) => confirmToggle(to)}
      />
      <ConfirmDialog
        open={Boolean(toggling) && !toggling?.isActive}
        onOpenChange={(o) => !o && setToggling(null)}
        title={toggling?.isActive ? "Desactivar usuario" : "Activar usuario"}
        description={toggleDescription}
        confirmLabel={toggling?.isActive ? "Desactivar" : "Activar"}
        destructive={Boolean(toggling?.isActive)}
        pending={pending}
        onConfirm={() => confirmToggle()}
      />
    </>
  );
}
