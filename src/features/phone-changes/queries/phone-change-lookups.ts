import "server-only";

import { and, desc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import { phoneChangeRequests } from "@/db/schema/phone-change-requests";
import type { TenantContext } from "@/lib/tenant/types";
import { normalizePhone } from "@/lib/utils/phone";

const t = phoneChangeRequests;

/** A member's pending request in the active tenant (at most one: partial unique index). */
export async function getPendingPhoneChange(
  ctx: TenantContext,
  userId: string,
): Promise<{ id: string; requestedPhone: string; createdAt: Date } | null> {
  const [row] = await db
    .select({ id: t.id, requestedPhone: t.requestedPhone, createdAt: t.createdAt })
    .from(t)
    .where(and(eq(t.tenantId, ctx.tenantId), eq(t.userId, userId), eq(t.status, "pending")))
    .orderBy(desc(t.createdAt))
    .limit(1);
  return row ?? null;
}

/**
 * Whether another member of the tenant already has this number, compared like the unique index
 * `memberships_tenant_whatsapp_unique` (last 10 digits). Defaults to excluding the actor.
 */
export async function isPhoneTakenInTenant(
  ctx: TenantContext,
  phone: string,
  excludeUserId: string = ctx.userId,
): Promise<boolean> {
  const digits = normalizePhone(phone);
  if (!digits) return false;
  const [row] = await db
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, ctx.tenantId),
        ne(memberships.userId, excludeUserId),
        sql`nullif(right(regexp_replace(${memberships.whatsappPhone}, '\\D', '', 'g'), 10), '') = ${digits}`,
      ),
    )
    .limit(1);
  return Boolean(row);
}
