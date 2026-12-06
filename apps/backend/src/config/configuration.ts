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
  // Created on startup if no admin user exists yet (see auth/admin-seed.service.ts).
  defaultAdmin: {
    email: (process.env.ADMIN_EMAIL ?? "admin@agrisync.com").trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD ?? "Password@123",
    firstName: process.env.ADMIN_FIRST_NAME ?? "System",
    lastName: process.env.ADMIN_LAST_NAME ?? "Administrator",
  },
});

export type AppConfig = ReturnType<typeof configuration>;
