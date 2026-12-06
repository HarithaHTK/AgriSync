import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Pure helpers for MCP access tokens and the OAuth 2.1 flow (no Nest, no database), so they can be unit-tested.
 */

/** The only scope: read the signed-in user's insights (market, business, stocks, weather and floods). */
export const MCP_SCOPE = "insights:read";
export const MCP_SCOPES = [MCP_SCOPE] as const;

/** Token prefixes: personal access token, OAuth access token, OAuth refresh token, OAuth authorization code. */
export const TOKEN_PREFIX = { personal: "agsk", access: "agso", refresh: "agsr", code: "agsc" } as const;
export type TokenType = keyof typeof TOKEN_PREFIX;

/** Path of the MCP endpoint, under the public origin. */
export const MCP_PATH = "/api/mcp";

/** A new random secret like `agsk_<43 base64url chars>` (32 random bytes). */
export function generateToken(type: TokenType): string {
  return `${TOKEN_PREFIX[type]}_${randomBytes(32).toString("base64url")}`;
}

/** Which kind of token this looks like, from its prefix, or null if it isn't one of ours. */
export function tokenType(token: string): TokenType | null {
  const m = /^(ags[korsc])_[A-Za-z0-9_-]{43}$/.exec(token);
  if (!m) return null;
  const entry = Object.entries(TOKEN_PREFIX).find(([, p]) => p === m[1]);
  return entry ? (entry[0] as TokenType) : null;
}

/** SHA-256 (hex) of a secret. Only this is stored, like login sessions. */
export const hashSecret = (secret: string) => createHash("sha256").update(secret).digest("hex");

/** What the user sees to tell their tokens apart: the prefix plus the first few characters. */
export const displayPrefix = (token: string) => token.slice(0, 12);

const VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;
const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;

/** Is this a well-formed S256 code challenge (base64url of a SHA-256, no padding)? */
export const isValidCodeChallenge = (challenge: string) => CHALLENGE.test(challenge);

/** PKCE (RFC 7636), S256 only: BASE64URL(SHA256(verifier)) must equal the challenge sent to /authorize. */
export function verifyPkce(verifier: string, challenge: string): boolean {
  if (!VERIFIER.test(verifier) || !isValidCodeChallenge(challenge)) return false;
  const expected = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const given = Buffer.from(challenge);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "about:", "blob:", "ftp:", "ws:", "wss:"]);

/**
 * Redirect URIs a client may register (OAuth 2.1 / RFC 8252): https anywhere, http only on loopback, or a private-use
 * scheme for desktop apps (e.g. `cursor://…`). No fragments, no credentials in the URL.
 */
export function isAllowedRedirectUri(uri: string): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.hash || url.username || url.password) return false;
  if (url.protocol === "https:") return !!url.hostname;
  if (url.protocol === "http:") return LOOPBACK_HOSTS.has(url.hostname);
  if (BLOCKED_SCHEMES.has(url.protocol)) return false;
  // Private-use scheme: RFC 8252 asks for reverse-domain style; accept any well-formed one that isn't blocked.
  return /^[a-z][a-z0-9+.-]*:$/.test(url.protocol);
}

/**
 * Exact redirect URI match (OAuth 2.1), except that loopback http URIs may use any port (RFC 8252 §7.3), since
 * desktop tools pick a free port each time.
 */
export function redirectUriMatches(registered: string[], given: string): boolean {
  if (registered.includes(given)) return true;
  let g: URL;
  try {
    g = new URL(given);
  } catch {
    return false;
  }
  if (g.protocol !== "http:" || !LOOPBACK_HOSTS.has(g.hostname)) return false;
  return registered.some((r) => {
    try {
      const u = new URL(r);
      return u.protocol === "http:" && u.hostname === g.hostname && u.pathname === g.pathname && u.search === g.search;
    } catch {
      return false;
    }
  });
}

/** The granted scope for a requested one: missing means the default; anything we don't offer is refused (null). */
export function parseScope(requested: string | undefined | null): string | null {
  const parts = (requested ?? "").split(/\s+/).filter(Boolean);
  if (!parts.length) return MCP_SCOPE;
  return parts.every((p) => (MCP_SCOPES as readonly string[]).includes(p)) ? [...new Set(parts)].join(" ") : null;
}

/** The MCP resource URL (RFC 8707) for a public origin, e.g. `https://agrisync.example/api/mcp`. */
export const mcpResourceUrl = (publicUrl: string) => publicUrl.replace(/\/$/, "") + MCP_PATH;

/** Does the `resource` a client asked for name this MCP server? Missing is fine; a trailing slash is ignored. */
export function resourceMatches(publicUrl: string, resource: string | undefined | null): boolean {
  if (!resource) return true;
  return resource.replace(/\/$/, "") === mcpResourceUrl(publicUrl);
}

/** Adds query parameters to a redirect URI, keeping any it already has. */
export function withParams(uri: string, params: Record<string, string | undefined>): string {
  const url = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, v);
  return url.toString();
}
