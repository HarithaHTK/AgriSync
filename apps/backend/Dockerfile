# AgriSync backend (NestJS + Prisma). Build from the repo root:
#   docker build -f apps/backend/Dockerfile -t agrisync-backend .
# Applies pending database migrations on start, then serves the API on BACKEND_PORT (default 3001).

FROM node:22-bookworm-slim AS base
# The Prisma schema engine (prisma migrate deploy) needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable

FROM base AS build
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/backend/package.json apps/backend/
# Install scripts are skipped here: the backend postinstall (prisma generate) needs the schema, copied below.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --filter @agrisync/backend... --ignore-scripts
COPY apps/backend apps/backend
RUN pnpm rebuild --filter @agrisync/backend... && pnpm --filter @agrisync/backend build
# Production dependencies only (prisma is one: it runs the migrations), in a self-contained folder.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm --filter @agrisync/backend deploy --prod --legacy /out \
  && cp -r apps/backend/dist /out/dist

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production BACKEND_PORT=3001
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3001
# Liveness only: any HTTP answer means the API is up (/api/health returns 503 when the portal or database is down).
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.BACKEND_PORT||3001)+'/api/health').then(()=>process.exit(0),()=>process.exit(1))"
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main.js"]
