import "server-only";

import { subMonths } from "date-fns";
import { and, asc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { pipelineStages } from "@/db/schema/catalogs";
import { prospects } from "@/db/schema/prospects";
import { tenants } from "@/db/schema/tenants";
import {
  membersWithPermission,
  notify,
  type NewNotification,
} from "@/features/notifications/services/notify";
import { isBranchScopedRole } from "@/lib/permissions/roles";
import { fullName } from "@/lib/utils/format";

import { formatFolio, resolveTemperatureLabels } from "../prospect-labels";
import { prospectLastActivityAt } from "../queries/prospect-activity";
import { tenantProspectAutoDeleteMonths } from "./prospect-retention";

/** Leads looked at per tenant and run (oldest activity first); the rest come on later days. */
const MAX_LEADS = 1000;

export type TenantStaleLeadsResult = {
  tenantId: string;
  months: number;
  leads: number;
  notified: number;
  error?: string;
};

/**
 * Daily job: warm / hot leads (open stages) without activity for the tenant's
 * `prospectAutoDeleteMonths` are not deleted; their seller and the branch managers get an in-app
 * notification. One per lead, user and inactivity episode (`dedupeKey` carries the last activity
 * date, so a lead that is touched and goes stale again notifies again).
 */
export async function notifyStaleLeads(now = new Date()): Promise<TenantStaleLeadsResult[]> {
  const rows = await db
    .select({ id: tenants.id, settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.isActive, true))
    .orderBy(asc(tenants.createdAt));

  const results: TenantStaleLeadsResult[] = [];
  for (const tenant of rows) {
    const months = tenantProspectAutoDeleteMonths(tenant.settings);
    try {
      const { leads, notified } = await notifyTenant(
        tenant.id,
        months,
        resolveTemperatureLabels(tenant.settings.temperatureLabels),
        subMonths(now, months),
      );
      results.push({ tenantId: tenant.id, months, leads, notified });
    } catch (e) {
      console.error(`[stale-leads] tenant ${tenant.id} failed`, e);
      results.push({
        tenantId: tenant.id,
        months,
        leads: 0,
        notified: 0,
        error: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return results;
}

async function notifyTenant(
  tenantId: string,
  months: number,
  labels: ReturnType<typeof resolveTemperatureLabels>,
  cutoff: Date,
): Promise<{ leads: number; notified: number }> {
  const stale = await db
    .select({
      id: prospects.id,
      folio: prospects.folio,
      firstName: prospects.firstName,
      lastName: prospects.lastName,
      temperature: prospects.temperature,
      branchId: prospects.branchId,
      assignedUserId: prospects.assignedUserId,
      lastActivityAt: sql<string>`${prospectLastActivityAt}`,
    })
    .from(prospects)
    .innerJoin(
      pipelineStages,
      and(
        eq(pipelineStages.id, prospects.stageId),
        eq(pipelineStages.tenantId, prospects.tenantId),
      ),
    )
    .where(
      and(
        eq(prospects.tenantId, tenantId),
        isNull(prospects.deletedAt),
        inArray(prospects.temperature, ["warm", "hot"]),
        notInArray(pipelineStages.category, ["converted", "not_interested"]),
        sql`${prospectLastActivityAt} < ${cutoff.toISOString()}::timestamptz`,
      ),
    )
    .orderBy(sql`${prospectLastActivityAt} asc`)
    .limit(MAX_LEADS);
  if (stale.length === 0) return { leads: 0, notified: 0 };

  // Branch managers = branch-scoped members who can assign prospects in that branch.
  const managers = (await membersWithPermission(tenantId, "prospects:assign")).filter(
    (m) => isBranchScopedRole(m.role) && m.branchId,
  );

  const items: NewNotification[] = [];
  for (const p of stale) {
    const day = new Date(p.lastActivityAt).toISOString().slice(0, 10);
    const recipients = new Set<string>(
      managers.filter((m) => m.branchId === p.branchId).map((m) => m.userId),
    );
    if (p.assignedUserId) recipients.add(p.assignedUserId);
    for (const userId of recipients) {
      items.push({
        userId,
        kind: "stale_lead",
        title: `${formatFolio(p.folio)} sin cambios en ${months} meses`,
        body: `${fullName(p.firstName, p.lastName)} (${labels[p.temperature].label}). Dale seguimiento o actualízalo.`,
        href: `/prospects/${p.id}`,
        dedupeKey: `stale-lead:${p.id}:${day}`,
      });
    }
  }
  return { leads: stale.length, notified: (await notify(db, tenantId, items)).length };
}
