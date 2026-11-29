import type { NextConfig } from "next";

// Next only reads .env files from this app's folder; load the repo-root one if present.
try {
  process.loadEnvFile("../../.env");
} catch {}

const backendUrl = process.env.BACKEND_URL ?? `http://localhost:${process.env.BACKEND_PORT ?? 3001}`;

const nextConfig: NextConfig = {
  // The portal calls /api/* on its own origin; Next forwards it to the NestJS backend.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${backendUrl}/api/:path*` }];
  },
};

export default nextConfig;
