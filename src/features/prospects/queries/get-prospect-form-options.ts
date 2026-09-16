import "server-only";

import { getBranchOptions } from "@/features/branches/queries/get-branches";
import {
  getActiveStages,
  getCatalogOptions,
  getDefaultStage,
} from "@/features/catalogs/queries/get-catalog-options";
import { getProductOptions } from "@/features/products/queries/get-product-options";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getDataScope } from "@/lib/permissions/scope";
import { isTenantWideRole } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";

import type { ProspectFormOptions } from "../components/prospect-form";

/** Everything the prospect form needs, already narrowed to the actor's scope. */
export async function getProspectFormOptions(ctx: TenantContext): Promise<ProspectFormOptions> {
  const scope = getDataScope(ctx);
  const [contactMethods, sources, stages, products, branches, assignees, defaultStage] =
    await Promise.all([
      getCatalogOptions(ctx, "contact_method"),
      getCatalogOptions(ctx, "lead_source"),
      getActiveStages(ctx),
      getProductOptions(ctx),
      getBranchOptions(ctx),
      getAssignableUsers(ctx),
      getDefaultStage(ctx),
    ]);

  const pinnedBranch =
    scope.kind === "tenant" ? null : (branches.find((b) => b.id === scope.branchId) ?? null);

  return {
    contactMethods: contactMethods.map((c) => ({ value: c.id, label: c.label })),
    sources: sources.map((c) => ({ value: c.id, label: c.label })),
    stages: stages.map((s) => ({ value: s.id, label: s.name, color: s.color })),
    products: products.map((p) => ({
      value: p.id,
      label: [p.name, p.model].filter(Boolean).join(" · "),
    })),
    branches:
      scope.kind === "tenant" ? branches.map((b) => ({ value: b.id, label: b.name })) : null,
    pinnedBranch,
    assignees: assignees.map((u) => ({
      id: u.id,
      name: u.name,
      branchId: u.branchId,
      tenantWide: isTenantWideRole(u.role),
    })),
    assigneeLocked: scope.kind === "own",
    defaultStageId: defaultStage.id,
  };
}
