import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { getBranchOptions } from "@/features/branches/queries/get-branches";
import { UserCreateButton } from "@/features/users/components/user-create-sheet";
import { UserFiltersBar } from "@/features/users/components/user-filters";
import { UserCardGrid, UserStatCards } from "@/features/users/components/user-overview";
import { UserTable, type UserRow } from "@/features/users/components/user-table";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getUserStats, listUsers } from "@/features/users/queries/list-users";
import { userFiltersSchema } from "@/features/users/schemas/user-schema";
import {
  assignableRoles,
  canManageMembership,
  canManageUsers,
  canSetMembershipActive,
  visibleRoles,
} from "@/features/users/services/membership-rules";
import { can } from "@/lib/permissions/can";
import { isTenantWideRole, ROLES } from "@/lib/permissions/roles";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";
import { getParam } from "@/lib/utils/search-params";

export const metadata: Metadata = { title: "Usuarios" };

export default async function UsersPage(props: PageProps<"/users">) {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "users:view")) forbidden();

  const sp = await props.searchParams;
  const parsed = userFiltersSchema.safeParse({
    q: getParam(sp, "q"),
    role: getParam(sp, "role"),
    branchId: getParam(sp, "branchId"),
    status: getParam(sp, "status"),
    page: getParam(sp, "page"),
  });
  const filters = parsed.success ? parsed.data : userFiltersSchema.parse({});

  const [result, stats, branches, assignable] = await Promise.all([
    listUsers(ctx, filters),
    getUserStats(ctx),
    getBranchOptions(ctx),
    can(ctx, "users:set_active")
      ? getAssignableUsers(ctx, undefined, { sellersOnly: true })
      : Promise.resolve([]),
  ]);

  // UI capabilities derived with the same pure rules the actions enforce server-side.
  const rows: UserRow[] = result.items.map((m) => {
    const target = { userId: m.userId, role: m.role, branchId: m.branchId };
    const manageable = canManageMembership(ctx, target);
    // Same rule the action applies: an admin may reset their own password (allowSelf).
    const canResetPassword = manageable || canManageMembership(ctx, target, { allowSelf: true });
    return {
      ...m,
      isSelf: m.userId === ctx.userId,
      canEdit: manageable,
      canToggle: canSetMembershipActive(ctx, target),
      canResetPassword,
    };
  });

  const hasFilters =
    Boolean(filters.q) ||
    Boolean(filters.role) ||
    Boolean(filters.branchId) ||
    filters.status !== "active";

  const canCreate = canManageUsers(ctx);
  const roles = assignableRoles(ctx, ROLES);

  return (
    <>
      <AppHeader title="Usuarios" />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          description={
            // Bajas stay with admin/supervisor (ADR 010): say so where a branch manager looks for it.
            canCreate && !can(ctx, "users:set_active")
              ? "Miembros de tu sucursal. Para dar de baja a alguien, pídelo a un supervisor o a un administrador."
              : "Miembros de la organización, sus roles y sucursales."
          }
          actions={
            canCreate ? <UserCreateButton assignableRoles={roles} branches={branches} /> : undefined
          }
        />
        <UserStatCards stats={stats} branchCount={branches.length} />
        <UserCardGrid
          rows={rows}
          canCreate={canCreate}
          assignableRoles={roles}
          branches={branches}
        />
        <section className="flex flex-col gap-4">
          <p className="px-5 text-xl font-medium">Lista de usuarios</p>
          <UserFiltersBar
            filters={filters}
            branches={branches}
            canExport={can(ctx, "users:export")}
            roles={visibleRoles(ctx, ROLES)}
          />
          <div className="flex flex-col gap-4">
            <UserTable
              rows={rows}
              total={result.total}
              page={result.page}
              pageSize={result.pageSize}
              hasFilters={hasFilters}
              canCreate={canCreate}
              assignableRoles={roles}
              branches={branches}
              transferCandidates={assignable.map((u) => ({
                userId: u.id,
                name: u.name,
                branchId: u.branchId,
                tenantWide: isTenantWideRole(u.role),
              }))}
            />
          </div>
        </section>
      </div>
    </>
  );
}
