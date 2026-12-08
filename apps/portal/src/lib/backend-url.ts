/**
 * Where the NestJS backend is, read at request time (not baked in at build time), so one portal build or Docker image
 * works against any backend. Used by the /api proxy (proxy.ts) and by server-side calls (session.ts).
 */
export function backendUrl(): string {
  return process.env.BACKEND_URL ?? `http://localhost:${process.env.BACKEND_PORT ?? 3001}`;
}
