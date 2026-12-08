// Shared by the app (via ConfigModule) and prisma.config.ts (Prisma CLI), so the
// connection URL is built from the POSTGRES_* vars in exactly one place.
export function buildDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  if (env.DATABASE_URL) return env.DATABASE_URL;
  const user = encodeURIComponent(env.POSTGRES_USER ?? "agrisync");
  const password = encodeURIComponent(env.POSTGRES_PASSWORD ?? "agrisync");
  const host = env.POSTGRES_HOST ?? "localhost";
  const port = env.POSTGRES_PORT ?? "5432";
  const database = encodeURIComponent(env.POSTGRES_DB ?? "agrisync");
  return `postgresql://${user}:${password}@${host}:${port}/${database}`;
}

/** "host:port" of a connection URL, for display. Never includes credentials. */
export function describeDatabaseUrl(url: string): string {
  try {
    const { hostname, port } = new URL(url);
    if (!hostname) return "unknown";
    return `${hostname}:${port || "5432"}`;
  } catch {
    return "unknown";
  }
}
