"use server";

import { requireTenantContext } from "@/lib/tenant/get-tenant-context";

/**
 * Keep-alive from `IdleGuard` while the user is active without navigating. Resolving the tenant
 * context refreshes `sessions.last_active_at` (or reports the session as expired).
 */
export async function touchSession(): Promise<{ active: boolean }> {
  try {
    await requireTenantContext();
    return { active: true };
  } catch {
    return { active: false };
  }
}
