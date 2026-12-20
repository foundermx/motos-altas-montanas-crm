import type { TenantSettings } from "@/db/schema/tenants";

/**
 * Inactivity timeout (shared computers in the branches): a session with no request for
 * `sessionIdleMinutes` is closed. Enforced on the server (`sessions.last_active_at`, checked
 * on every request in `resolveTenantContext`) and in the browser (`IdleGuard` signs out and
 * pings while the user is active but not navigating, e.g. typing a long form).
 */
export const SESSION_IDLE_MINUTES_OPTIONS = [5, 10, 15, 30, 60] as const;
export const DEFAULT_SESSION_IDLE_MINUTES = 5;

/** A request refreshes `last_active_at` at most this often (avoids a write per request). */
export const SESSION_TOUCH_INTERVAL_MS = 30_000;

export function tenantSessionIdleMinutes(
  settings: Pick<TenantSettings, "sessionIdleMinutes">,
): number {
  const v = settings.sessionIdleMinutes;
  return (SESSION_IDLE_MINUTES_OPTIONS as readonly number[]).includes(v as number)
    ? (v as number)
    : DEFAULT_SESSION_IDLE_MINUTES;
}

export type IdleVerdict = "expired" | "touch" | "fresh";

/**
 * What to do with a session last active at `lastActiveAt`. Writes are throttled, so the stored
 * value can trail the real last request by up to `SESSION_TOUCH_INTERVAL_MS`: that lag is added to
 * the window. Otherwise a user answering `IdleGuard`'s warning in its last seconds would find the
 * server session already gone (the browser still signs out at exactly `idleMinutes`).
 */
export function sessionIdleVerdict(
  lastActiveAt: Date,
  idleMinutes: number,
  now: Date,
): IdleVerdict {
  const elapsed = now.getTime() - lastActiveAt.getTime();
  if (elapsed > idleMinutes * 60_000 + SESSION_TOUCH_INTERVAL_MS) return "expired";
  return elapsed > SESSION_TOUCH_INTERVAL_MS ? "touch" : "fresh";
}
