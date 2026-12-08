import path from "node:path";
import type { NextConfig } from "next";

// Next only reads .env files from this app's folder; load the repo-root one if present.
try {
  process.loadEnvFile("../../.env");
} catch {}

const nextConfig: NextConfig = {
  // Self-contained server in .next/standalone for the Docker image (apps/portal/Dockerfile). The tracing root is the
  // monorepo root so workspace dependencies are included.
  output: "standalone",
  outputFileTracingRoot: path.join(import.meta.dirname, "../.."),
  // /api/* and /.well-known/oauth-* are forwarded to the backend by src/proxy.ts (at runtime, from BACKEND_URL).
  // AI calls (chat with tool rounds, briefs) can take over a minute; Next's proxy cuts off at 30 s by default and the
  // portal then sees "socket hang up". It's an idle timeout: the streaming assistant endpoints (/stream) send data or a
  // keep-alive ping at least every 15 s, so long answers aren't cut off.
  experimental: { proxyTimeout: 120_000 },
};

export default nextConfig;
