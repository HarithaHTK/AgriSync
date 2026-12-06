import { type NextRequest, NextResponse } from "next/server";

// Must match SESSION_COOKIE in apps/backend/src/auth/auth.service.ts.
const SESSION_COOKIE = "agrisync_session";

/**
 * Optimistic check only: no session cookie on a protected page → /login, which comes back here after signing in.
 * The real check (valid session, correct role) happens in the pages via lib/session.ts,
 * and the backend enforces it again on every API call.
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.has(SESSION_COOKIE)) {
    const login = new URL("/login", req.nextUrl);
    login.searchParams.set("next", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/seller/:path*", "/supplier/:path*", "/admin/:path*", "/oauth/:path*"],
};
