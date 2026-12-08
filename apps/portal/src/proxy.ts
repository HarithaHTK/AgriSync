import { type NextRequest, NextResponse } from "next/server";
import { backendUrl } from "./lib/backend-url";

// Must match SESSION_COOKIE in apps/backend/src/auth/auth.service.ts.
const SESSION_COOKIE = "agrisync_session";

/**
 * Paths forwarded to the NestJS backend. The portal calls /api/* on its own origin; /.well-known/oauth-* are the MCP
 * server's OAuth discovery documents, which AI tools look for at the root of the origin they connect to.
 * This is done here rather than as a next.config.ts rewrite because rewrites are fixed at build time, and BACKEND_URL
 * must be read when the server starts (one Docker image for every environment).
 */
const BACKEND_PATH = /^\/(api(\/|$)|\.well-known\/oauth-(protected-resource|authorization-server)(\/|$))/;

/**
 * Backend paths: forwarded as they are.
 * Portal pages: optimistic check only: no session cookie on a protected page → /login, which comes back here after
 * signing in. The real check (valid session, correct role) happens in the pages via lib/session.ts, and the backend
 * enforces it again on every API call.
 */
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (BACKEND_PATH.test(pathname)) {
    return NextResponse.rewrite(new URL(pathname + search, backendUrl()));
  }
  if (!req.cookies.has(SESSION_COOKIE)) {
    const login = new URL("/login", req.nextUrl);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/api/:path*",
    "/.well-known/oauth-protected-resource/:path*",
    "/.well-known/oauth-authorization-server",
    "/dashboard/:path*",
    "/seller/:path*",
    "/supplier/:path*",
    "/admin/:path*",
    "/oauth/:path*",
  ],
};
