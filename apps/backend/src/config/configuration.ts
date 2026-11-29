import { buildDatabaseUrl } from "./database-url.js";

export const configuration = () => ({
  port: Number(process.env.BACKEND_PORT ?? 3001),
  portalUrl: process.env.PORTAL_URL ?? `http://localhost:${process.env.PORTAL_PORT ?? 3000}`,
  db: {
    host: process.env.POSTGRES_HOST ?? "localhost",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    url: buildDatabaseUrl(),
  },
});

export type AppConfig = ReturnType<typeof configuration>;
