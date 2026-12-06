import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AuthResponse, Role } from "./types";

// Server-side calls go straight to the backend (same default as the /api rewrite in next.config.ts).
const backendUrl = () => process.env.BACKEND_URL ?? `http://localhost:${process.env.BACKEND_PORT ?? 3001}`;

/** Calls the backend on behalf of the signed-in user by forwarding their cookies. */
export async function backendFetch(path: string): Promise<Response> {
  const cookie = (await cookies()).toString();
  return fetch(`${backendUrl()}${path}`, { headers: { cookie }, cache: "no-store" });
}

/** The signed-in user, verified by the backend (memoized per render). Null when signed out or expired. */
export const getSession = cache(async (): Promise<AuthResponse | null> => {
  try {
    const res = await backendFetch("/api/auth/me");
    return res.ok ? ((await res.json()) as AuthResponse) : null;
  } catch {
    return null;
  }
});

/** Requires a signed-in user with the given role; anyone else is sent to their own home (or /login). */
async function requireRole(role: Role): Promise<AuthResponse> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role !== role) redirect(session.redirectTo);
  return session;
}

/** Buyer dashboard pages (/dashboard). The backend enforces this again on every API call. */
export const requireBuyer = () => requireRole("BUYER");

/** Seller portal pages (/seller). */
export const requireSeller = () => requireRole("SELLER");

/** Supplier portal pages (/supplier): producers and growers. */
export const requireSupplier = () => requireRole("SUPPLIER");

/** Admin portal pages (/admin). The backend enforces this again on every admin API call. */
export const requireAdmin = () => requireRole("ADMIN");

/** Login/register pages: send already signed-in users on to `next` (a safe local path) or their home. */
export async function redirectIfSignedIn(next?: string | null): Promise<void> {
  const session = await getSession();
  if (session) redirect(next ?? session.redirectTo);
}
