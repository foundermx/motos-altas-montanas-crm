import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic, cookie-only checks (no DB access here — see Next.js auth guidance).
 * Real authorization happens in the data access layer (`requireTenantContext`, `runAction`).
 *
 *  - Blocks public self sign-up: users are created by tenant admins server-side.
 *  - Redirects unauthenticated visitors of app pages to /login.
 */
const PUBLIC_PATHS = new Set(["/login", "/no-access"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Sign-up and self-service profile edits are admin-only flows (see `lib/auth/auth.ts`).
  if (pathname.startsWith("/api/auth/sign-up") || pathname.startsWith("/api/auth/update-user")) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (pathname.startsWith("/api/")) return NextResponse.next();

  const hasSession = Boolean(getSessionCookie(request));

  if (!hasSession && !PUBLIC_PATHS.has(pathname)) {
    const url = new URL("/login", request.url);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
