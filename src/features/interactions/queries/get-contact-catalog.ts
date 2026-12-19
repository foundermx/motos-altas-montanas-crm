import "server-only";

import {
  getActiveStages,
  getCatalogOptions,
} from "@/features/catalogs/queries/get-catalog-options";
import type { TenantContext } from "@/lib/tenant/types";
import { tenantTimeZone } from "@/lib/utils/time-zone";

import type { ContactCatalog } from "../components/contact-catalog-context";

/** Everything the contact form offers, once per page (see `ContactCatalogProvider`). */
export async function getContactCatalog(ctx: TenantContext): Promise<ContactCatalog> {
  const [types, outcomes, stages] = await Promise.all([
    getCatalogOptions(ctx, "interaction_type"),
    getCatalogOptions(ctx, "interaction_outcome"),
    getActiveStages(ctx),
  ]);
  return {
    types: types.map((t) => ({ id: t.id, label: t.label })),
    outcomes: outcomes.map((o) => ({ id: o.id, label: o.label, stageId: o.stageId })),
    stages,
    timeZone: tenantTimeZone(ctx),
  };
}
