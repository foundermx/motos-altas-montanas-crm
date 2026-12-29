import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { HTTP_BLOCKED_AUTH_PATHS } from "@/lib/auth/blocked-paths";

/**
 * Optimistic, cookie-only checks (no DB access here — see Next.js auth guidance).
 * Real authorization happens in the data access layer (`requireTenantContext`, `runAction`).
 *
 *  - Blocks public self sign-up and the other auth endpoints that only run server-side
 *    (`lib/auth/blocked-paths.ts`): users are created by tenant admins server-side.
 *  - Redirects unauthenticated visitors of app pages to /login.
 */
const PUBLIC_PATHS = new Set(["/login", "/no-access"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Sign-up, profile edits and password reset run only through server actions (`lib/auth/auth.ts`).
  if (HTTP_BLOCKED_AUTH_PATHS.some((p) => pathname.startsWith(`/api/auth${p}`))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();

  const hasSession = Boolean(getSessionCookie(request));

  // Invitations open without a session: the link itself is checked by the page and its action.
  if (!hasSession && !PUBLIC_PATHS.has(pathname) && !pathname.startsWith("/invite/")) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  // The PWA manifest and service worker must stay public: browsers fetch them without cookies.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
