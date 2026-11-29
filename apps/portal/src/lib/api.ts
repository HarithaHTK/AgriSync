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
    const msg = (data as ApiError | null)?.message ?? `Request failed (HTTP ${res.status}).`;
    return { ok: false, errors: Array.isArray(msg) ? msg : [msg] };
  } catch {
    return { ok: false, errors: ["Can't reach the server. Please try again."] };
  }
}
