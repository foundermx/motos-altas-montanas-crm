/**
 * Coming back after signing in: someone who opens a notice (or any link) with their session gone
 * lands on `/login?next=…` and, once in, on the screen they were opening.
 */

/** Set by the proxy on page requests: the path being opened, for pages that find no session. */
export const NEXT_PATH_HEADER = "x-crm-path";

const BASE = "https://crm.invalid";

/**
 * An internal path (`/prospects/…?tab=x#y`) or null. Anything that could leave the CRM
 * (`//evil.com`, `/\evil.com`, `https://…`) is refused, so a crafted link can't send anyone away.
 */
export function safeNextPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/")) return null;
  try {
    const url = new URL(value, BASE);
    if (url.origin !== BASE) return null;
    url.searchParams.delete("_rsc"); // Next's client-navigation marker, not part of the page
    const path = url.pathname + url.search + url.hash;
    return path === "/" || url.pathname === "/login" ? null : path;
  } catch {
    return null;
  }
}

/** The login page, carrying where to come back to (when there is somewhere to come back to). */
export function loginPath(next: string | null | undefined): string {
  const safe = safeNextPath(next);
  return safe ? `/login?next=${encodeURIComponent(safe)}` : "/login";
}
