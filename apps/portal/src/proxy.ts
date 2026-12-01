import { type NextRequest, NextResponse } from "next/server";

// Must match SESSION_COOKIE in apps/backend/src/auth/auth.service.ts.
const SESSION_COOKIE = "agrisync_session";

/**
 * Optimistic check only: no session cookie on a protected page → /login.
 * The real check (valid session, correct role) happens in the pages via lib/session.ts,
 * and the backend enforces it again on every API call.
 */
export function proxy(req: NextRequest) {
  if (!req.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/seller/:path*", "/supplier/:path*", "/admin/:path*"],
};
