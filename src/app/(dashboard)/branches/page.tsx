import type { Metadata } from "next";
import { forbidden } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { PageHeader } from "@/components/shared/page-header";
import { BranchTable } from "@/features/branches/components/branch-table";
import { listBranches } from "@/features/branches/queries/get-branches";
import { can } from "@/lib/permissions/can";
import { requireTenantContextOrRedirect } from "@/lib/tenant/get-tenant-context";

export const metadata: Metadata = { title: "Sucursales" };

export default async function BranchesPage() {
  const ctx = await requireTenantContextOrRedirect();
  if (!can(ctx, "branches:view")) forbidden();

  const branches = await listBranches(ctx, { includeInactive: true });

  return (
    <>
      <AppHeader />
      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        <PageHeader
          title="Sucursales"
          description="Administra las sucursales de la organización."
        />
        <BranchTable
          branches={branches}
          canCreate={can(ctx, "branches:create")}
          canUpdate={can(ctx, "branches:update")}
        />
      </div>
    </>
  );
}
