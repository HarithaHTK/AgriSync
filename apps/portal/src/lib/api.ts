import type { ApiError } from "./types";

export type ApiResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

/** Browser-side JSON call to the backend (through the /api rewrite). Normalizes NestJS errors to a message list. */
export async function apiRequest<T = unknown>(method: string, path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.ok) return { ok: true, data: data as T };
    return { ok: false, errors: apiErrors(res.status, data) };
  } catch {
    return { ok: false, errors: ["Can't reach the server. Please try again."] };
  }
}

/** The messages in a NestJS error body, or a generic one for the status. */
export function apiErrors(status: number, body: unknown): string[] {
  const msg = (body as ApiError | null)?.message ?? `Request failed (HTTP ${status}).`;
  return Array.isArray(msg) ? msg : [msg];
}
