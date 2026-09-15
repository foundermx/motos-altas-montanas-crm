import "server-only";

import { cookies } from "next/headers";

export const ACTIVE_TENANT_COOKIE = "crm_active_tenant";

export async function readActiveTenantCookie(): Promise<string | null> {
  const store = await cookies();
  return store.get(ACTIVE_TENANT_COOKIE)?.value ?? null;
}

/** Only call from Server Actions / Route Handlers (cookies are read-only in RSC). */
export async function writeActiveTenantCookie(tenantId: string): Promise<void> {
  const store = await cookies();
  store.set(ACTIVE_TENANT_COOKIE, tenantId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
