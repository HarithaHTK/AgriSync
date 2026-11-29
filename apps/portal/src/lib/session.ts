import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AuthResponse } from "./types";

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

/** Portal dashboard pages: buyers and sellers. Admins are sent to their own portal. */
export async function requireUser(): Promise<AuthResponse> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role === "ADMIN") redirect("/admin");
  return session;
}

/** Admin portal pages: ADMIN only. The backend enforces this again on every admin API call. */
export async function requireAdmin(): Promise<AuthResponse> {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.user.role !== "ADMIN") redirect("/dashboard");
  return session;
}

/** Login/register pages: send already signed-in users to their home. */
export async function redirectIfSignedIn(): Promise<void> {
  const session = await getSession();
  if (session) redirect(session.redirectTo);
}
