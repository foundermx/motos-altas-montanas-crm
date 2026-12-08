import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/db/client";
import { memberships } from "@/db/schema/memberships";
import type { TenantContext } from "@/lib/tenant/types";

/** The actor's WhatsApp number in the active tenant (it lives on the membership). */
export async function getOwnWhatsappPhone(ctx: TenantContext): Promise<string | null> {
  const [own] = await db
    .select({ whatsappPhone: memberships.whatsappPhone })
    .from(memberships)
    .where(and(eq(memberships.id, ctx.membershipId), eq(memberships.tenantId, ctx.tenantId)))
    .limit(1);
  return own?.whatsappPhone ?? null;
}
