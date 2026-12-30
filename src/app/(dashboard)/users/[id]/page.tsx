import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { UserAvatar } from "@/components/shared/user-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EntityActivityList } from "@/features/audit-log/components/entity-activity-list";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { MemberActions } from "@/features/users/components/member-actions";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import {
  findMembershipIdByUserId,
  getMembershipOrThrow,
} from "@/features/users/queries/get-membership-or-throw";
import { listUsers } from "@/features/users/queries/list-users";
import { userFiltersSchema } from "@/features/users/schemas/user-schema";
import { assignableRoles } from "@/features/users/services/membership-rules";
import { toUserRow } from "@/features/users/services/user-row";
import { isAppError } from "@/lib/errors/app-error";
import { can } from "@/lib/permissions/can";
import { ROLE_LABELS, ROLES } from "@/lib/permissions/roles";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { formatDate, formatRelative } from "@/lib/utils/format";
import { uuidSchema } from "@/lib/validation/common";

export const metadata: Metadata = { title: "Usuario" };

export default async function UserDetailPage(props: PageProps<"/users/[id]">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "users:view")) forbidden();

  const { id } = await props.params;
  if (!uuidSchema.safeParse(id).success) {
    // Activity log links use the user id: open that user's membership in this tenant.
    const membershipId = await findMembershipIdByUserId(ctx, id);
    if (!membershipId) notFound();
    redirect(`/users/${membershipId}`);
  }

  let member;
  try {
    // Tenant + branch/own scope already enforced here; out of scope ⇒ NOT_FOUND.
    member = await getMembershipOrThrow(ctx, id, { includeRemoved: true });
  } catch (error) {
    if (isAppError(error) && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  const canToggle = can(ctx, "users:set_active");
  const [list, branches, sellers] = await Promise.all([
    listUsers(ctx, userFiltersSchema.parse({ status: "all" }), member.id),
    getBranchOptions(ctx),
    canToggle ? getAssignableUsers(ctx, undefined, { sellersOnly: true }) : Promise.resolve([]),
  ]);
  const row = list.items[0] ? toUserRow(ctx, list.items[0]) : null;

  return (
    <>
      <AppHeader>
        <Button asChild variant="ghost" size="sm">
          <Link href="/users">
            <ChevronLeft />
            Usuarios
          </Link>
        </Button>
      </AppHeader>
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          leading={
            <UserAvatar
              name={member.name}
              image={member.image}
              className="size-14 [&_[data-slot=avatar-fallback]]:text-lg"
            />
          }
          title={member.name}
          description={member.email}
          actions={
            <>
              <StatusBadge
                label={member.removedAt ? "Despedida" : member.isActive ? "Activa" : "Inactiva"}
                color={member.isActive ? "var(--success)" : null}
              />
              {/* Only sellers have leads: nothing to open for a manager or an empty portfolio. */}
              {can(ctx, "prospects:view") && row && row.assignedProspectCount > 0 ? (
                <Button asChild variant="outline">
                  <Link href={`/prospects?assignedUserId=${member.userId}`}>
                    Ver prospectos asignados
                  </Link>
                </Button>
              ) : null}
              {row ? (
                <MemberActions
                  as="page"
                  user={row}
                  assignableRoles={assignableRoles(ctx, ROLES)}
                  branches={branches}
                  transferCandidates={sellers.map((u) => ({
                    userId: u.id,
                    name: u.name,
                    branchId: u.branchId,
                  }))}
                />
              ) : null}
            </>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle>Datos</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-muted-foreground text-sm">Correo</p>
              <p className="truncate">{member.email}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Rol</p>
              <p>{ROLE_LABELS[member.role]}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Sucursal</p>
              <p>
                {member.branchId && member.branchName ? (
                  <Link href={`/branches/${member.branchId}`} className="hover:underline">
                    {member.branchName}
                  </Link>
                ) : (
                  "—"
                )}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Alta</p>
              <p>{formatDate(member.createdAt)}</p>
            </div>
            <div>
              <p className="text-muted-foreground text-sm">Último acceso</p>
              <p>{row?.lastSeenAt ? formatRelative(row.lastSeenAt) : "Sin registro"}</p>
            </div>
            {row?.deactivation ? (
              <div>
                <p className="text-muted-foreground text-sm">
                  {member.removedAt ? "Despido" : "Baja"}
                </p>
                <p>
                  {formatDate(row.deactivation.at)}
                  {row.deactivation.to ? ` · cartera pasada a ${row.deactivation.to}` : ""}
                </p>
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
                <EntityActivityList entityType="user" entityId={member.userId} limit={20} />
              </Suspense>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </>
  );
}
