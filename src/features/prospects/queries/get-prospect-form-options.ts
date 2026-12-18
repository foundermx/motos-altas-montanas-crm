import "server-only";

import { getBranchOptions } from "@/features/branches/queries/get-branches";
import {
  getActiveStages,
  getCatalogOptions,
  getDefaultStage,
} from "@/features/catalogs/queries/get-catalog-options";
import { productLabel } from "@/features/products/product-label";
import { getProductOptions } from "@/features/products/queries/get-product-options";
import { getAssignableUsers } from "@/features/users/queries/get-assignable-users";
import { getDataScope } from "@/lib/permissions/scope";
import { isTenantWideRole } from "@/lib/permissions/roles";
import type { TenantContext } from "@/lib/tenant/types";

import type { ProspectFormOptions } from "../components/prospect-form";
import { CANCELLED_CATEGORY } from "../services/cancel-rules";
import { CONVERTED_CATEGORY } from "../services/convert-rules";
import { countOverdueByUser } from "@/features/follow-ups/queries/count-overdue-follow-ups";
import { NEW_CATEGORY } from "../services/stage-history-rules";

/** Everything the prospect form needs, already narrowed to the actor's scope. */
export async function getProspectFormOptions(ctx: TenantContext): Promise<ProspectFormOptions> {
  const scope = getDataScope(ctx);
  const [
    contactMethods,
    sources,
    financingCompanies,
    stages,
    products,
    branches,
    assignees,
    defaultStage,
    interactionTypes,
    interactionOutcomes,
    overdue,
  ] = await Promise.all([
    getCatalogOptions(ctx, "contact_method"),
    getCatalogOptions(ctx, "lead_source"),
    getCatalogOptions(ctx, "financing_company"),
    getActiveStages(ctx),
    getProductOptions(ctx),
    getBranchOptions(ctx),
    getAssignableUsers(ctx, undefined, { sellersOnly: true }),
    getDefaultStage(ctx),
    getCatalogOptions(ctx, "interaction_type"),
    getCatalogOptions(ctx, "interaction_outcome"),
    // Whoever picks the seller sees who is blocked by overdue follow-ups (43); sellers pick nobody.
    scope.kind === "own" ? Promise.resolve(new Map<string, number>()) : countOverdueByUser(ctx),
  ]);

  const newStageIds = stages.filter((s) => s.category === NEW_CATEGORY).map((s) => s.id);
  const pinnedBranch =
    scope.kind === "tenant" ? null : (branches.find((b) => b.id === scope.branchId) ?? null);

  return {
    contactMethods: contactMethods.map((c) => ({ value: c.id, label: c.label })),
    sources: sources.map((c) => ({ value: c.id, label: c.label })),
    financingCompanies: financingCompanies.map((c) => ({ value: c.id, label: c.label })),
    stages: stages.map((s) => ({ value: s.id, label: s.name, color: s.color })),
    cancelStageIds: stages.filter((s) => s.category === CANCELLED_CATEGORY).map((s) => s.id),
    newStageIds,
    convertedStageIds: stages.filter((s) => s.category === CONVERTED_CATEGORY).map((s) => s.id),
    products: products.map((p) => ({ value: p.id, label: productLabel(p) })),
    branches:
      scope.kind === "tenant" ? branches.map((b) => ({ value: b.id, label: b.name })) : null,
    pinnedBranch,
    assignees: assignees.map((u) => ({
      id: u.id,
      name: u.name,
      branchId: u.branchId,
      tenantWide: isTenantWideRole(u.role),
      overdue: overdue.get(u.id) ?? 0,
    })),
    assigneeLocked: scope.kind === "own",
    defaultStageId: defaultStage.id,
    interactionTypes: interactionTypes.map((c) => ({ value: c.id, label: c.label })),
    // Only for the alta's first interaction past Nuevo: outcomes without contact cannot be it.
    interactionOutcomes: interactionOutcomes
      .filter((c) => !c.stageId || !newStageIds.includes(c.stageId))
      .map((c) => ({ value: c.id, label: c.label })),
  };
}
