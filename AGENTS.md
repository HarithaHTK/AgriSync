# AgriSync: guide for coding agents

AgriSync is an agricultural marketplace linking buyers (hotels, supermarkets), sellers (wholesalers) and suppliers
(farmers). This is a monorepo:

| Path | What | Read before changing it |
|---|---|---|
| `apps/backend` | NestJS API, Prisma, PostgreSQL | `README.md`, `docs/qa/business-rule-decisions.md` |
| `apps/portal` | Next.js web portal | `README.md`, `apps/portal/AGENTS.md` |
| `apps/mobile` | Flutter app (Android first) | `apps/mobile/AGENTS.md` |
| `docs/openapi.yaml` | API contract, generated from the backend | Never edit by hand |

## Rules for the whole repo

- **The backend decides; clients display.** Business rules (capacity, status changes, who may do what) live in
  `apps/backend`. If a client needs a new rule or calculation, add it to the API.
- **The API contract flows one way:** change the backend, run `pnpm openapi`, then regenerate the mobile client
  (`apps/mobile/docs/architecture.md`, "API client"). Commit all of it together.
- **Don't break the portal.** It uses the same endpoints as the mobile app. Make API changes additive: new optional
  parameters and fields, not renamed or removed ones.
- **Confirmed business rules stay as they are.** D1 to D4 in `docs/qa/business-rule-decisions.md` were confirmed by the
  product owner. Ask before changing their behaviour.
- **Never edit an applied migration.** Create a new one with `pnpm db:migrate`.
- **Never commit `.env`**, keystores, Firebase service accounts or other secrets.

## Branches and commits

`main` always works. Nobody commits to it directly; changes arrive by pull request.

- **One task, one branch, one pull request.** Start from an up-to-date `main`.
- **Names:** `<type>/<short-name>`, with type `feat`, `fix`, `chore` or `docs`. Mobile branches start with `mobile-`, and
  roadmap tasks list their branch name: `feat/mobile-theme`. Backend work for the app is `feat/api-<short-name>`.
- **Commits:** `<type>(<scope>): <what changed>`, with scope `backend`, `portal` or `mobile`. Each commit passes its checks.
- **Depending on unmerged work:** branch from that branch and tell the owner. Merge in order, oldest first.
- **Before starting,** run `git status`. If there are changes you didn't make, stop and ask. Don't stash or discard them.
- **Push finished task branches, then stop.** The owner opens and merges the pull requests. Don't open one yourself.
- **Ask the owner before** force-pushing, or deleting a branch.

## Commands

Setup, scripts and tests for the backend and portal are in `README.md`. `pnpm dev` starts the database, API
(port 3001) and portal (port 3000). Mobile commands are in `apps/mobile/AGENTS.md`.
