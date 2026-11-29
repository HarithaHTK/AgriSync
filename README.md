# AgriSync

pnpm-workspaces monorepo:

| Path | What |
|---|---|
| `apps/backend` | NestJS API (`BACKEND_PORT`, default 3001), Prisma ORM |
| `apps/backend/prisma` | `schema.prisma` + SQL migrations (source of truth for the DB schema) |
| `apps/portal`  | Next.js (App Router) frontend (`PORTAL_PORT`, default 3000): **only renders data** |
| `docs/openapi.yaml` | API contract, generated from the backend code (`pnpm openapi`) |
| `docker-compose.yml` | PostgreSQL 16 container |

## Prerequisites

- Node.js ≥ 20.19
- pnpm (`corepack enable pnpm`; the version is pinned in `package.json` → `packageManager`)
- Docker

## Run

```bash
cp .env.example .env     # first time only
pnpm install             # also generates the Prisma client
pnpm start               # = db:up → db:deploy (apply migrations) → dev
```

Open http://localhost:3000 (or whatever `PORTAL_PORT` is set to).

Ports and credentials live in the root `.env`; see `.env.example`. `BACKEND_URL` / `PORTAL_URL` default to `localhost` plus those ports.

## Scripts (run from the repo root)

| Script | Does |
|---|---|
| `pnpm dev` | Backend + portal in watch mode |
| `pnpm build` | Build every app |
| `pnpm db:up` / `db:down` / `db:logs` | Manage the Postgres container |
| `pnpm db:migrate` | Change the schema: edit `schema.prisma`, then run this to create + apply a migration |
| `pnpm db:deploy` | Apply pending migrations (what CI/production runs) |
| `pnpm db:studio` | Browse the database in Prisma Studio |
| `pnpm openapi` | Regenerate `docs/openapi.yaml` from the backend code |

Target one app with `--filter`, e.g. `pnpm --filter @agrisync/backend add zod`.

## Backend layout (`apps/backend/src`)

| Path | What |
|---|---|
| `main.ts` | Bootstrap: `/api` prefix, CORS, shutdown hooks |
| `app.module.ts` | Root module: `ConfigModule` (reads the root `.env`), `PrismaModule`, feature modules |
| `config/` | Typed config (`AppConfig`) + the shared database-URL builder |
| `prisma/` | Global `PrismaService` (Prisma client on a `pg` pool) |
| `app.setup.ts` | Shared wiring (`/api` prefix, CORS, shutdown hooks, Swagger) |
| `swagger.ts` | OpenAPI document + Swagger UI setup |
| `health/` | `GET /api/health`: controller, service, response DTOs |
| `scripts/export-openapi.ts` | Writes the generated spec to `docs/openapi.yaml` |

New features go in their own module (`src/<feature>/<feature>.module.ts`) and are added to `AppModule`.
NestJS 12 is ESM-only, so relative imports use the `.js` extension.

## API docs (Swagger)

With the backend running:

| URL | What |
|---|---|
| http://localhost:3001/api/docs | Swagger UI (try requests in the browser) |
| http://localhost:3001/api/docs-json | OpenAPI spec (JSON) |
| http://localhost:3001/api/docs-yaml | OpenAPI spec (YAML) |

The spec is generated from the code: `@ApiTags`/`@ApiOperation`/`@Api…Response` on controllers and
`@ApiProperty` on response DTO classes (Swagger can't see TypeScript interfaces, so response
shapes are classes). When you add or change an endpoint, decorate it and run `pnpm openapi`
to refresh the committed `docs/openapi.yaml`.

## Portal layout (`apps/portal/src`)

| Path | What |
|---|---|
| `app/` | App Router: `layout.tsx`, `page.tsx`, `globals.css` |
| `components/` | UI components (`"use client"` only where needed) |
| `lib/` | Data hooks + API types (mirror `docs/openapi.yaml`) |

`next.config.ts` rewrites `/api/*` to the backend (`BACKEND_URL`, default `http://localhost:$BACKEND_PORT`).
`scripts/next.mjs` starts `next dev` / `next start` on `PORTAL_PORT` (the Next CLI can't read the root `.env` itself).

## Database

- The Prisma client is generated into `apps/backend/src/generated/prisma` (git-ignored) and imported from `src/db.ts`.
- The connection URL is built from the `POSTGRES_*` vars in `.env`; set `DATABASE_URL` to override it.
- Never edit an applied migration; create a new one with `pnpm db:migrate`.

## Health check: `GET /api/health`

If the portal shows **"All systems operational"**, then:

1. **Portal → Backend**: the portal loaded the report through `/api/health` (a Next.js rewrite forwards it to the backend).
2. **Backend → Database**: the backend inserted a row into `health_checks` and read it back (a real write + read, not just a ping).
3. **Backend → Portal**: the backend reached the portal over HTTP (`PORTAL_URL`).

Returns `200` when everything is up and `503` when anything is down (same body shape).
The backend decides every status, label and message; the portal just displays them.
