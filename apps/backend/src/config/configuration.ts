import { buildDatabaseUrl, describeDatabaseUrl } from "./database-url.js";

export const configuration = () => ({
  port: Number(process.env.BACKEND_PORT ?? 3001),
  portalUrl: process.env.PORTAL_URL ?? `http://localhost:${process.env.PORTAL_PORT ?? 3000}`,
  // Where the health check probes the portal. Defaults to PORTAL_URL; set it when the backend reaches the portal at a
  // different address than browsers do (e.g. http://portal:3000 between Docker containers).
  portalHealthUrl:
    process.env.PORTAL_HEALTH_URL ?? process.env.PORTAL_URL ?? `http://localhost:${process.env.PORTAL_PORT ?? 3000}`,
  // True when neither is set, so the health page can flag a deployment still probing the local default.
  portalUrlIsDefault: !process.env.PORTAL_HEALTH_URL && !process.env.PORTAL_URL,
  db: {
    // Taken from the connection URL itself (DATABASE_URL or the POSTGRES_* vars), so it matches what we connect to.
    address: describeDatabaseUrl(buildDatabaseUrl()),
    url: buildDatabaseUrl(),
  },
  auth: {
    sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 24 * 7),
    // Mobile sessions (bearer token) last longer and renew while the app is used: each request in the second half of
    // the lifetime pushes the expiry out again, so someone who opens the app at least monthly stays signed in.
    mobileSessionTtlHours: Number(process.env.MOBILE_SESSION_TTL_HOURS ?? 24 * 30),
    // How long an admin's account invite link stays valid.
    inviteTtlHours: Number(process.env.INVITE_TTL_HOURS ?? 24 * 7),
    // Send the session cookie only over HTTPS. Defaults to on in production.
    secureCookies: (process.env.SECURE_COOKIES ?? String(process.env.NODE_ENV === "production")) === "true",
  },
  // Google Weather API, called from the backend with the same key as the portal's maps (GOOGLE_MAPS_API_KEY): enable
  // "Weather API" on that key. Calls send the portal URL as Referer so a referrer-restricted key still accepts them.
  weather: {
    apiKey: process.env.GOOGLE_MAPS_API_KEY?.trim() || null,
    baseUrl: (process.env.GOOGLE_WEATHER_BASE_URL ?? "https://weather.googleapis.com/v1").replace(/\/$/, ""),
  },
  // Google Flood Forecasting API (Flood Hub), same key and Referer as weather. The API is waitlist-only: until Google
  // approves the project it answers 403 and the map says flood data isn't enabled yet.
  floods: {
    apiKey: process.env.GOOGLE_MAPS_API_KEY?.trim() || null,
    baseUrl: (process.env.GOOGLE_FLOODS_BASE_URL ?? "https://floodforecasting.googleapis.com/v1").replace(/\/$/, ""),
  },
  // MCP server (/api/mcp) for users' own AI tools. publicUrl is the origin AI tools reach it on: the portal, which
  // forwards /api/* and /.well-known/* to this backend. It is the OAuth issuer and part of the MCP resource URL.
  mcp: {
    publicUrl: (process.env.MCP_PUBLIC_URL ?? process.env.PORTAL_URL ?? `http://localhost:${process.env.PORTAL_PORT ?? 3000}`).replace(/\/$/, ""),
    accessTokenTtlMinutes: Number(process.env.MCP_ACCESS_TOKEN_TTL_MINUTES ?? 60),
    refreshTokenTtlDays: Number(process.env.MCP_REFRESH_TOKEN_TTL_DAYS ?? 30),
  },
  // In-portal AI assistant on Gemini (Google Gen AI SDK). Vertex AI on a GCP project when GOOGLE_GENAI_USE_VERTEXAI is
  // true (credentials: GOOGLE_APPLICATION_CREDENTIALS_JSON, a service-account key as JSON text, else Application
  // Default Credentials); otherwise the Gemini API with GEMINI_API_KEY. Neither set: the assistant is off.
  assistant: {
    vertex: (process.env.GOOGLE_GENAI_USE_VERTEXAI ?? "").trim().toLowerCase() === "true",
    project: process.env.GOOGLE_CLOUD_PROJECT?.trim() || null,
    location: process.env.GOOGLE_CLOUD_LOCATION?.trim() || "global",
    credentialsJson: process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON?.trim() || null,
    apiKey: process.env.GEMINI_API_KEY?.trim() || null,
    model: process.env.ASSISTANT_MODEL?.trim() || "gemini-3.8-flash",
    briefCacheMinutes: Number(process.env.ASSISTANT_BRIEF_CACHE_MINUTES ?? 30),
    // Most tokens one saved AI chat may grow to before it's closed; never more than the model's input window.
    chatMaxTokens: Number(process.env.ASSISTANT_CHAT_MAX_TOKENS ?? 200_000),
  },
  // Created on startup if no admin user exists yet (see auth/admin-seed.service.ts).
  defaultAdmin: {
    email: (process.env.ADMIN_EMAIL ?? "admin@agrisync.com").trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD ?? "Password@123",
    firstName: process.env.ADMIN_FIRST_NAME ?? "System",
    lastName: process.env.ADMIN_LAST_NAME ?? "Administrator",
  },
});

export type AppConfig = ReturnType<typeof configuration>;
