import { Building2, ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { DataTableShell } from "@/components/shared/data-table-shell";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { PhoneLink } from "@/components/shared/phone-link";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EntityActivityList } from "@/features/audit-log/components/entity-activity-list";
import { getBranchOrThrow, listBranchMembers } from "@/features/branches/queries/get-branches";
import { isAppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import { ROLE_LABELS } from "@/lib/permissions/roles";
import { canAccessBranch } from "@/lib/permissions/scope";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Sucursal" };

export default async function BranchDetailPage(props: PageProps<"/branches/[id]">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "branches:view")) forbidden();

  const { id } = await props.params;
  if (!uuidSchema.safeParse(id).success) notFound();

  let branch;
  try {
    branch = await getBranchOrThrow(ctx, id);
  } catch (error) {
    if (isAppError(error) && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  // Out of scope ⇒ NOT_FOUND, so existence is never leaked.
  if (!canAccessBranch(ctx, branch.id)) notFound();

  const members = await listBranchMembers(ctx, branch.id);
  const canViewUsers = can(ctx, "users:view");

  return (
    <>
      <AppHeader>
        <Button asChild variant="ghost" size="sm">
          <Link href="/branches">
            <ChevronLeft />
            Sucursales
          </Link>
        </Button>
      </AppHeader>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          leading={
            <span className="bg-muted text-muted-foreground flex size-14 shrink-0 items-center justify-center rounded-full">
              <Building2 className="size-7" aria-hidden />
            </span>
          }
          title={branch.name}
          description={[branch.code, branch.city].filter(Boolean).join(" · ") || undefined}
          actions={
            <Badge variant={branch.isActive ? "secondary" : "outline"}>
              {branch.isActive ? "Activa" : "Inactiva"}
            </Badge>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Datos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-muted-foreground text-sm">Código</p>
              <p>{branch.code ?? "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Ciudad</p>
              <p>{branch.city ?? "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Teléfono</p>
              {branch.phone ? <PhoneLink phone={branch.phone} name={branch.name} /> : "—"}
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Dirección</p>
              <p>{branch.address ?? "—"}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              Usuarios asignados
              <Badge variant="secondary" className="tabular-nums">
                {members.length}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {members.length === 0 ? (
              <EmptyState
                icon={Building2}
                title="Sin usuarios"
                description="Todavía no hay integrantes asignados a esta sucursal."
              />
            ) : (
              <DataTableShell>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead className="text-right">Prospectos</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {members.map((m) => (
                      <TableRow key={m.userId} className={m.isActive ? undefined : "opacity-60"}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <UserAvatar
                              name={m.name}
                              image={m.image}
                              className="size-10 [&_[data-slot=avatar-fallback]]:text-sm"
                            />
                            <div className="min-w-0">
                              <p className="font-medium">{m.name}</p>
                              <p className="text-muted-foreground truncate text-sm">{m.email}</p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{ROLE_LABELS[m.role]}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {m.assignedProspectCount}
                        </TableCell>
                        <TableCell>
                          <Badge variant={m.isActive ? "secondary" : "outline"}>
                            {m.isActive ? "Activo" : "Inactivo"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </DataTableShell>
            )}
            {canViewUsers ? (
              <div className="mt-4">
                <Button asChild variant="outline">
                  <Link href={`/users?branchId=${branch.id}`}>Administrar usuarios</Link>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {can(ctx, "activity_log:view") ? (
          <Card>
            <CardHeader>
              <CardTitle>Historial de cambios</CardTitle>
            </CardHeader>
            <CardContent>
              <Suspense fallback={<Skeleton className="h-24 w-full" />}>
                <EntityActivityList entityType="branch" entityId={branch.id} limit={20} />
              </Suspense>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
