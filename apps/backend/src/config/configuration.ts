import { buildDatabaseUrl } from "./database-url.js";

export const configuration = () => ({
  port: Number(process.env.BACKEND_PORT ?? 3001),
  portalUrl: process.env.PORTAL_URL ?? `http://localhost:${process.env.PORTAL_PORT ?? 3000}`,
  db: {
    host: process.env.POSTGRES_HOST ?? "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    url: buildDatabaseUrl(),
  },
  auth: {
    sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 24 * 7),
    // Send the session cookie only over HTTPS. Defaults to on in production.
    secureCookies: (process.env.SECURE_COOKIES ?? String(process.env.NODE_ENV === "production")) === "true",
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
