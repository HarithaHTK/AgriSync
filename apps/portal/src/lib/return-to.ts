/**
 * A page to go back to after signing in (`/login?next=…`), only if it's a path on this site: never another origin
 * (`//evil.example`, `/\evil.example`) and never an API route.
 */
export function safeReturnTo(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (raw.startsWith("/api/") || raw.length > 2048) return null;
  return raw;
}
