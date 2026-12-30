import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { HTTP_BLOCKED_AUTH_PATHS } from "@/lib/auth/blocked-paths";
import { loginPath, NEXT_PATH_HEADER } from "@/lib/auth/next-path";

/**
 * Optimistic, cookie-only checks (no DB access here — see Next.js auth guidance).
 * Real authorization happens in the data access layer (`requireTenantContext`, `runAction`).
 *
 *  - Blocks public self sign-up and the other auth endpoints that only run server-side
 *    (`lib/auth/blocked-paths.ts`): users are created by tenant admins server-side.
 *  - Redirects unauthenticated visitors of app pages to /login, remembering the page (`?next=`),
 *    so opening a notice with the session gone ends on that notice's screen after signing in.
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
  const path = pathname + request.nextUrl.search;

  // Invitations open without a session: the link itself is checked by the page and its action.
  if (!hasSession && !PUBLIC_PATHS.has(pathname) && !pathname.startsWith("/invite/")) {
    return NextResponse.redirect(new URL(loginPath(path), request.url));
  }

  // A cookie whose session already ended (idle timeout) is caught by the page itself, which
  // reads the path here to send the user back to it (`requireTenantContextOrRedirect`).
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(NEXT_PATH_HEADER, path);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  // The PWA manifest and service worker must stay public: browsers fetch them without cookies.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)",
  ],
};
