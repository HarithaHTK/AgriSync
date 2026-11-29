import { defineConfig } from "prisma/config";
import { buildDatabaseUrl } from "./src/config/database-url.js";

// The Prisma CLI doesn't read .env on its own; load the repo-root one if present
// (in CI/production the variables come from the real environment instead).
try {
  process.loadEnvFile("../../.env");
} catch {}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: buildDatabaseUrl() },
});
