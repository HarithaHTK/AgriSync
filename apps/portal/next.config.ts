import type { NextConfig } from "next";

// Next only reads .env files from this app's folder; load the repo-root one if present.
try {
  process.loadEnvFile("../../.env");
} catch {}

const backendUrl = process.env.BACKEND_URL ?? `http://localhost:${process.env.BACKEND_PORT ?? 3001}`;

const nextConfig: NextConfig = {
  // The portal calls /api/* on its own origin; Next forwards it to the NestJS backend. /.well-known/oauth-* are the
  // MCP server's OAuth discovery documents, which AI tools look for at the root of the origin they connect to.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${backendUrl}/api/:path*` },
      {
        source: "/.well-known/oauth-protected-resource/:path*",
        destination: `${backendUrl}/.well-known/oauth-protected-resource/:path*`,
      },
      { source: "/.well-known/oauth-authorization-server", destination: `${backendUrl}/.well-known/oauth-authorization-server` },
    ];
  },
};

export default nextConfig;
