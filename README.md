# AgriSync

pnpm-workspaces monorepo:

| Path | What |
|---|---|
| `apps/backend` | NestJS API (`BACKEND_PORT`, default 3001), Prisma ORM |
| `apps/backend/prisma` | `schema.prisma` + SQL migrations (source of truth for the DB schema) |
| `apps/portal`  | Next.js (App Router) frontend (`PORTAL_PORT`, default 3000): **only renders data** |
| `apps/mobile`  | Flutter app (Android first); see `apps/mobile/README.md` |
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
pnpm dev                 # = db:up → db:deploy (apply migrations) → backend + portal
```

Open http://localhost:3000 (or whatever `PORTAL_PORT` is set to) and sign in.

Ports and credentials live in the root `.env`; see `.env.example`. `BACKEND_URL` / `PORTAL_URL` default to `localhost` plus those ports.

## Scripts (run from the repo root)

| Script | Does |
|---|---|
| `pnpm dev` | Start Postgres, apply pending migrations, then run backend + portal in watch mode (`pnpm start` is an alias) |
| `pnpm dev:apps` | Backend + portal only (skips the database steps) |
| `pnpm build` | Build every app |
| `pnpm db:up` / `db:down` / `db:logs` | Manage the Postgres container |
| `pnpm db:migrate` | Change the schema: edit `schema.prisma`, then run this to create + apply a migration |
| `pnpm db:deploy` | Apply pending migrations (what CI/production runs) |
| `pnpm db:studio` | Browse the database in Prisma Studio |
| `pnpm openapi` | Regenerate `docs/openapi.yaml` from the backend code |
| `pnpm docker:up` / `docker:build` / `docker:down` | Build and run the production Docker images with Postgres (see [Docker](#docker)) |

Target one app with `--filter`, e.g. `pnpm --filter @agrisync/backend add zod`.

## Tests

| Command | Runs |
|---|---|
| `pnpm --filter @agrisync/backend test` | Builds the backend, then unit tests for pure business rules (`apps/backend/test/unit`) |
| `pnpm --filter @agrisync/backend test:e2e` | Supply-chain scenarios against the **running** app (`pnpm dev` first) as the demo users (`apps/backend/test/scenarios`) |

The scenarios sign in as `buyer+N` / `seller+N` / `supplier+N@demo.com` (password `Demo@12345`; override with
`DEMO_PASSWORD`). To target another backend, set `BACKEND_URL` **and** `DATABASE_URL`: some scenarios also change dates
directly in the database, by default the dev one on port 5432. They write uniquely named test data into the dev
database. Results and the QA record are in `docs/qa/`.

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
| `auth/` | Register/login/logout/me, session cookie, `AuthGuard` + `@Roles()`, default-admin seed |
| `admin/` | Admin-only user management: `GET /api/admin/users`, `PATCH` / `DELETE /api/admin/users/:id` |
| `mcp/` | MCP server (`/api/mcp`), personal tokens, OAuth 2.1 (`mcp/oauth/`); see [MCP server](#mcp-server-avatar-menu--mcp-server) |
| `insights-tools/` | The read-only insights tools shared by the MCP server and the AI assistant |
| `home/` | `GET /api/home`: the mobile app's Home in one call, from the same services as the full lists |
| `notifications/` | In-app notifications: written with `notify()` in the transaction that caused them, reminders on read |
| `assistant/` | AI assistant on Gemini (`/api/assistant`); see [AI assistant](#ai-assistant-gemini-on-gcp) |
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
| `lib/` | Data hooks + API types (mirror `docs/openapi.yaml`); `session.ts` = server-side session checks |
| `proxy.ts` | Optimistic redirect to `/login?next=…` when there is no session cookie |

`proxy.ts` forwards `/api/*` (and the MCP server's `/.well-known/oauth-*` documents) to the backend (`BACKEND_URL`, default `http://localhost:$BACKEND_PORT`). It reads `BACKEND_URL` per request, not at build time.
`scripts/next.mjs` starts `next dev` / `next start` on `PORTAL_PORT` (the Next CLI can't read the root `.env` itself).

## Docker

The backend and the portal each have their own production image, built from the repo root:

```bash
docker build -f apps/backend/Dockerfile -t agrisync-backend .
docker build -f apps/portal/Dockerfile  -t agrisync-portal  .
```

| Image | Listens on | Runtime env |
|---|---|---|
| `agrisync-backend` | 3001 | `DATABASE_URL` (or `POSTGRES_*`), `PORTAL_URL` (the portal's public URL), `ADMIN_*`, plus the optional ones in `.env.example` (Maps, Gemini, MCP, sessions). `PORTAL_HEALTH_URL` if the backend reaches the portal at another address. |
| `agrisync-portal` | 3000 (`PORT`) | `BACKEND_URL` (where `/api/*` goes, read at runtime), `GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_MAP_ID` |

Starting points for each image: `.env.backend.example` and `.env.portal.example`. Copy them to `.env.backend` / `.env.portal` (git-ignored) and run with `docker run --env-file`.

- The backend runs `prisma migrate deploy` every time it starts, before the API, so a new image brings its migrations with it.
- Neither image needs build args; the same images work in every environment.
- With `NODE_ENV=production` the session cookie is `Secure` (`SECURE_COOKIES`), so serve the portal over HTTPS (browsers make an exception for `localhost`).

**Test locally:** `pnpm docker:up` builds both images and starts them with Postgres (compose profile `apps`) on the
usual ports, so stop `pnpm dev` first. It reads the root `.env` and uses the same database volume as `pnpm dev`.
`pnpm docker:down` stops it. Open http://localhost:3000.

## Database

- The Prisma client is generated into `apps/backend/src/generated/prisma` (git-ignored) and imported from `src/db.ts`.
- The connection URL is built from the `POSTGRES_*` vars in `.env`; set `DATABASE_URL` to override it.
- Never edit an applied migration; create a new one with `pnpm db:migrate`.

## Marketplace flow

The main flow is **buyer → seller → supplier**. Buyers are large entities that need big quantities, more than one
supplier can usually fill:

1. A **buyer** publishes a demand to the feed. By default only **sellers** see it; the buyer can also share it with
   **suppliers** (audience "sellers and suppliers"), when publishing or later.
2. A **seller** requests to supply part of it. When the buyer accepts, it becomes the seller's **order**.
3. The seller splits the order into pieces from smaller suppliers: contacts they add themselves, or AgriSync
   suppliers found by publishing the unassigned part to the **suppliers' feed**. A supplier's request there, once the
   seller accepts it, becomes a confirmed piece of the order.
4. A **large supplier** who can cover a buyer's demand can request it **directly** from a demand the buyer shared with
   suppliers. When the buyer accepts, it becomes the supplier's order, just like a seller's.

Feed posts follow their source (the buyer's demand, or the seller's order and its pieces), keep a change history, and
close once suppliers cover the whole quantity or the source is withdrawn.

It also works the other way round, with **produce offers**: sellers and suppliers publish what they already have
(product, quantity, price, when it's available) to the **market**.

- **Buyers** get a tabbed Market too: other buyers' demands (view only), sellers' stock and suppliers' produce. They
  request part of an offer for one of their demands (same unit). When the poster accepts, it's added to the buyer's
  supplies and becomes the poster's order.
- **Sellers** get a tabbed Market: buyers' demands, other sellers' stock (view only, to compare prices) and
  suppliers' produce. They request part of a supplier's offer for one of their orders; when the supplier accepts, they
  become a confirmed piece of that order.
- **Suppliers** get the same tabbed Market: buyers' demands (with sellers' orders that need suppliers), sellers' stock
  and other suppliers' produce. Offers are view only for them, to compare prices.

An offer's available quantity drops as requests are accepted (and comes back if the resulting order or piece is
cancelled). It closes by itself when nothing is left, or the poster can close it.

## Authentication

| Route | Who | What |
|---|---|---|
| `/login`, `/register` | Anyone | Sign-in / sign-up forms |
| `/dashboard` | `BUYER` | Buyer portal: market (buyer demands, sellers' stock, supplier produce), supply & demand, consumption, traders, prices, products |
| `/seller` | `SELLER` | Seller portal: market (buyer demands, other sellers' stock, supplier produce), supply requests, orders (split across suppliers, publish to the suppliers' feed), my produce |
| `/supplier` | `SUPPLIER` | Supplier portal for producers / growers: market (buyer demands, sellers' stock, supplier produce), supply requests, direct orders, my produce |
| `/admin` | `ADMIN` | Admin portal: manage users (edit name/email/role, reset password, delete) + system health |
| `/` | | Redirects to the signed-in user's portal, or `/login` |

Signed-in users who open another role's portal are redirected to their own.

**Roles**: `ADMIN`, `BUYER`, `SELLER`, `SUPPLIER`. A supplier is someone who grows vegetables or produces goods.
Registration asks for first name, last name, email, password + confirmation, and whether the user is a buyer, a seller
or a supplier. The open types are `OPEN_ACCOUNT_TYPES` in `apps/backend/src/auth/dto/auth.dto.ts` (keep the `enabled`
flags in `apps/portal/src/components/auth-form.tsx` in sync). `ADMIN` can never be chosen at registration.

**Traders** (every portal's Traders page) are the people a user buys from or sells to. AgriSync users they dealt with
are added automatically; others are found by name or email (`GET /api/traders/search`) and added
(`POST /api/traders/link`). Someone who isn't on AgriSync is added with a required email as a **placeholder**: one per
email, shared by everyone who adds that email. Adding an email that's already a user's or a placeholder's is refused
(409) and the portal asks whether it's the same person, then links to that one. When the person signs up (or accepts an
admin invite, or changes their email) with that email, every trader pointing at the placeholder links to their account.

**User management safety rules** (enforced by the backend): an admin can't delete, suspend or demote themselves, the
last active admin can't be demoted, deleted or suspended, and a password reset signs that user out everywhere. Admins
can assign any role.

**Suspending** a user (Users page) blocks sign-in, ends their sessions and revokes their MCP tokens; their data stays and
an admin can reactivate them. **Inviting** creates a one-time link (`/invite/<token>`, valid `INVITE_TTL_HOURS`,
default 168) that the admin copies and sends; the invitee sets their name and password and gets the invited role (any
role, including `ADMIN`). There is no email sending: the link is only shown to the admin, and can be renewed or revoked.

**Default admin**: on startup the backend creates an admin from `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_FIRST_NAME` / `ADMIN_LAST_NAME`
(defaults `admin@agrisync.com` / `Password@123`) if no `ADMIN` user exists. It never modifies an existing admin,
so changing `ADMIN_PASSWORD` later has no effect; set it before the first start.

**Sessions**: login sets an httpOnly `agrisync_session` cookie holding a random token; only its SHA-256 is stored
(`sessions` table), so logout revokes it server-side. Passwords are hashed with scrypt. The portal calls the backend
through the `/api` rewrite, so the cookie lives on the portal's origin.
The mobile app signs in with `client: "MOBILE"` in the login or register body. It gets the token in the response
(`token`, `expiresAt`) and no cookie, then sends `Authorization: Bearer <token>`. The same `AuthGuard` accepts either.
Mobile sessions last 30 days (`MOBILE_SESSION_TTL_HOURS`) and renew: a request in the second half of the lifetime
extends it to a full one. MCP tokens (`agsk_…`, `agso_…`) live in other tables and are not sessions.

**Protecting endpoints**: add `@UseGuards(AuthGuard)` (signed in) plus `@Roles("ADMIN")` (role) to a controller or
handler, and import `AuthModule` in its module; `@CurrentUser()` injects the user. The backend is the source of
truth: the portal's page checks only decide where to redirect.

## Google Maps (saved locations)

Avatar menu → **Locations** lets every user save places on a Google Map: the map opens on their current position (browser geolocation), they drag the pin, click the map or search an address, name it, and save. One location is the default. Backend: `GET/POST /api/locations`, `PATCH/DELETE /api/locations/:id` (table `user_locations`).

It runs on Google Maps Platform in your GCP project, through Google's official React library [`@vis.gl/react-google-maps`](https://visgl.github.io/react-google-maps/):

1. In the [Cloud Console](https://console.cloud.google.com/google/maps-apis), pick the project (billing enabled) and enable **Maps JavaScript API**, **Places API (New)** (address search) and **Geocoding API** (address from the pin).
2. **Keys & Credentials → Create credentials → API key.** Restrict it to **Websites** (`http://localhost:3000/*` and your production URLs) and to those three APIs (plus **Weather API**, see Weather below).
3. Optional: **Map management → Create Map ID** (JavaScript, vector) for your own map styling. Without one the portal uses Google's `DEMO_MAP_ID`.
4. Put them in the root `.env`: `GOOGLE_MAPS_API_KEY=…` and optionally `GOOGLE_MAPS_MAP_ID=…`. Restart the portal after changing them (they are read at runtime, so no rebuild is needed).

The key is a browser key, so it is visible in the page by design; the referrer and API restrictions are what protect it. Without a key the Locations page still lists, deletes and re-defaults saved locations and explains what's missing.

## Weather (Insights → Weather)

Insights → **Weather** maps your saved locations, your traders' locations (the ones who use AgriSync) or the whole market (buyers and sellers per district, no names), with the weather marked on each pin: **Now**, or any of the next **10 days** (Google's forecast limit). Backend: `GET /api/locations/traders`, `GET /api/locations/market` and `GET /api/weather?view=mine|traders|market`.

Weather comes from the [Google Weather API](https://developers.google.com/maps/documentation/weather), with the same `GOOGLE_MAPS_API_KEY` as the maps:

1. In the same GCP project, enable **Weather API**.
2. On the maps key, add **Weather API** to its API restrictions. Keep the HTTP referrer restriction: the backend calls Google with the portal's URL (`PORTAL_URL`) as `Referer`, so make sure that URL matches one of the key's allowed referrers.
3. Restart the backend.

**Floods** (switch on the map, off by default) come from the [Google Flood Forecasting API](https://developers.google.com/flood-forecasting) (Flood Hub, which covers Sri Lanka), with the same key. `GET /api/floods?view=…` gives each place the nearest river gauge within 25 km: its latest severity (extreme / severe / above normal / no flooding), whether the water is rising, the forecast window, and a predicted severity per day when the gauge's forecast and thresholds are available. It also marks every gauge in Sri Lanka with a warning. The API is **waitlist-only**: apply on that page, send Google your Cloud project ID when asked, then enable **Flood Forecasting API** in the project and add it to the key's API restrictions. Until then the map says flood forecasts aren't enabled yet.

A **My places / Whole country** option chooses where weather and floods are shown: on the current view's pins, or on all 25 districts of Sri Lanka, each at the centre of its cities (`?view=country`; for floods, the worst river gauge within 30 km of each district centre). Places within about 1 km share a forecast, market weather is one point per district, and forecasts are cached for 30 minutes, which keeps API usage low. Without a key the map still works and explains what's missing.

## Manage AI (admin portal → Manage AI)

Admins switch AI off **for everyone at once** (master switch) or one feature at a time: the **MCP server**, **AI briefs**,
**AI chat** and the **AI assistant**. The backend enforces it (`src/ai-settings/`, `@RequireAi(...)` on each route):
a switched-off feature answers **503**, and `GET /api/assistant/status` reports `enabled` (assistant), `briefs`, `chat`
and `mcp` so the portal and app hide what's off. Turning MCP off **pauses** tokens (they work again when it's back on);
saved AI chats are kept while chat is off. These switches sit above each user's own settings (briefs, data sources).
The settings are one row in `system_settings`; no row means everything is on. The admin **Dashboard** (`/admin`,
`GET /api/admin/dashboard`) shows users, AI status and usage, system health and marketplace activity.

## MCP server (avatar menu → MCP server)

Buyers, sellers and suppliers can connect their own AI tool (Claude Code, Claude Desktop / claude.ai, Cursor, VS Code, ChatGPT, …) to their insights over the [Model Context Protocol](https://modelcontextprotocol.io). The **MCP server** page in the avatar menu shows the server URL (`<MCP_PUBLIC_URL>/api/mcp`, the portal's own origin by default), ready-to-paste setup for each tool, the user's personal tokens and the apps they connected.

**Tools** (all read-only, each calling the same service as the matching Insights tab, as the token's user):

| Tool | Insights tab | Backend service |
| --- | --- | --- |
| `get_business_finance` | Business | `StockService.finance` (+ `OrdersService.list` for sellers and suppliers) |
| `get_stock_insights`, `list_stock_lots` | Stocks | `StockService.insights`, `StockService.listLots` |
| `get_market_insights` | Market | `MarketService.insights` |
| `list_market_demands` | Market page | `FeedService.listFeed` (open posts you can see, compacted; filter `product`, `limit`) |
| `list_market_offers` | Market page | `OffersService.listMarket` (open offers from others, compacted; `availability`: now, upcoming; `product`, `limit`) |
| `get_weather`, `get_flood_warnings` | Weather | `WeatherService.forView`, `FloodsService.forView` (`view`: mine, traders, market, country) |
| `list_my_orders` | Selling → Orders | `OrdersService.list` (orders to deliver, open first by delivery date, with totals; `status`, `product`, `limit`) |
| `list_my_offers` | Selling → My stocks | `OffersService.listMine` (your stock and produce on the market, with requests waiting for you; `product`, `limit`) |
| `list_my_requests` | Selling → My requests | `SupplyRequestsService.listMine` / `listForBuyer`, `OffersService.listSent` / `listReceived`, `TradeRequestsService.list` (ones waiting for your reply first; `side`: selling, buying; `place`: market, off_market; `status`, `product`, `limit`) |
| `list_my_produce_plans` | Selling → My produce | `ProducePlansService.list` (suppliers only; crops to harvest first, with what's committed and at risk; `product`, `limit`) |

**Two ways to sign in**, both scoped to `insights:read` and to one user (admins can't use it):

- **Personal token** (`agsk_…`): created on the MCP server page and shown once. Sent as `Authorization: Bearer <token>`. It can expire after 30, 90 or 365 days, or never. Example: `claude mcp add --transport http agrisync http://localhost:3000/api/mcp --header "Authorization: Bearer agsk_…"`.
- **OAuth 2.1**: tools that support it only need the URL. The flow:
  1. A request to `/api/mcp` without a token gets a 401 whose `WWW-Authenticate` header points to `/.well-known/oauth-protected-resource/api/mcp` (RFC 9728).
  2. From there the tool finds `/.well-known/oauth-authorization-server` (RFC 8414) and registers itself at `/api/oauth/register` (RFC 7591).
  3. It sends the user to `/api/oauth/authorize`, which forwards them to the portal's `/oauth/consent` page (signing in first if needed) to choose **Allow** or **Deny**.
  4. The tool exchanges the code at `/api/oauth/token` with PKCE (S256 only).
  5. Access tokens (`agso_…`) last 1 hour. Refresh tokens (`agsr_…`) last 30 days and rotate on every use. Replaying an old refresh token, or reusing a code, revokes the whole connection.

**Security:**
- Only SHA-256 hashes of tokens and codes are stored (tables `mcp_tokens`, `oauth_clients`, `oauth_codes`).
- Revoking a token or disconnecting an app takes effect on the next request.
- Redirect URIs must be https, http on loopback (any port), or an app's own scheme, and must match exactly what the client registered.
- `/api/mcp`, the token, registration and revocation endpoints and the discovery documents allow any origin, without cookies. The consent endpoints only accept the portal.

The MCP endpoint is stateless Streamable HTTP (POST only, JSON responses). The portal forwards `/api/*` and `/.well-known/oauth-*` to the backend, so in production set `MCP_PUBLIC_URL` (defaults to `PORTAL_URL`) to the public https origin. It is the OAuth issuer and part of the resource URL tokens are bound to. Try it with `npx @modelcontextprotocol/inspector` pointed at `http://localhost:3000/api/mcp`.

## AI assistant (Gemini on GCP)

Every signed-in page has an **AgriSync assistant** (the sparkle button, bottom right):

- **Knows the open page.** Each message carries the page's path. The backend works out what the page shows (`assistant/page-context.ts`, for example "Order details (orderId=…)" or "Market insights") and which tools fit it. The client never sends prompt text of its own.
- **Reads your own data.** It uses Gemini function calling with the same read-only tools as the [MCP server](#mcp-server-avatar-menu--mcp-server) (`insights-tools/`). They run as the signed-in user, so it sees exactly what that user sees and can't change anything. Admins get the chat without data tools.
- **Greets you after sign-in.** The first page after signing in opens the assistant with a short greeting that offers help (`POST /api/assistant/greeting`). It falls back to a fixed line if Gemini is unavailable.
- **Market brief.** The Market page starts with a **Market brief**: what's needed, what's for sale and coming, prices, 2–4 opportunities for you (advice depends on whether you're a buyer, seller or supplier) and a risk to watch (`GET /api/assistant/market-brief`). It's written from the same market tools the MCP server offers (`get_market_insights`, `list_market_demands`, `list_market_offers`) and cached like the daily brief.
- **Insights briefs.** Each Insights tab (Business, Stocks, Market, Weather) starts with a detailed brief: a headline, three sections fixed per tab, 2–4 actions for you (by role) and a risk to watch (`GET /api/assistant/insights-brief/:tab`, `tab` = `business`, `stocks`, `market` or `weather`). Each is written only from that tab's MCP tools: `get_business_finance`; `get_stock_insights` and `list_stock_lots`; `get_market_insights`; `get_weather` and `get_flood_warnings` for your places. Cached per user and tab like the daily brief.
- **Selling briefs.** Each Selling page starts with a detailed brief like the Insights tabs: headline, three sections fixed per page, 2–4 actions for you (by role) and a risk to watch (`GET /api/assistant/selling-brief/:page`). `stocks` (My stocks) reads `list_stock_lots`, `get_stock_insights` and `list_my_offers`; `orders` reads `list_my_orders`; `requests` reads `list_my_requests`; `produce` (My produce, suppliers only, 403 for others) reads `list_my_produce_plans` and `list_my_offers`. Cached per user and page like the daily brief.
- **Closing a brief.** Every brief closes to a sparkle icon and opens again from it, remembered per browser and per brief. A closed brief isn't fetched, so it costs no Gemini call.
- **Daily brief.** The buyer, seller and supplier dashboards start with **Today's brief**, one or two sentences each on the market, your business and your stock (`GET /api/assistant/brief`). The brief is built from the business, stock and market insights, comes back as structured JSON, and is cached per user for 30 minutes (`ASSISTANT_BRIEF_CACHE_MINUTES`). **Ask more** opens the assistant with a follow-up question.

The mobile app uses the same chat and daily brief. It sends `client: "MOBILE"` with each message, so the assistant explains things by the app's screens (`assistant/mobile-app.ts`) instead of the portal's pages.

The floating assistant's chat history lives only in the browser tab (sessionStorage, last 30 messages) and is sent with each turn (`POST /api/assistant/chat`). Nothing is stored on the server, and history resets on sign-in and logout.

### AI chat (saved chats)

**AI chat** (in every portal's menu before Marketplace, and in the top bar) is a full-page chat like Gemini's, for long conversations you can come back to:

- **Saved on the server.** Each user can have up to **5 chats** (`assistant_chats`, `assistant_chat_messages`). Leave and come back later, from any browser, and carry on. At 5 chats, starting another answers 409: delete one first. A chat is titled from its first message and can be renamed.
- **General knowledge plus your data.** It answers general questions (farming, crops, pests, markets, business) from Gemini's own knowledge, and reads your AgriSync data with the same read-only insights tools as the MCP server.
- **Token limit per chat.** Each turn sends the whole conversation, so a chat grows. After each reply the chat's size (Gemini's `usageMetadata`: prompt plus reply tokens) is stored. When it reaches the limit, the chat is closed: the stream sends a `limit` event, the portal says *You've reached the maximum length for this chat*, and further messages answer 409. The limit is `ASSISTANT_CHAT_MAX_TOKENS` (default 200,000), never more than the model's input window (read from Gemini's model info on first use).
- **Endpoints:** `GET`/`POST /api/assistant/chats`, `GET`/`PATCH`/`DELETE /api/assistant/chats/:id`, and `POST /api/assistant/chats/:id/messages/stream` (Server-Sent Events: `delta`, `tool`, `limit`, `done`). If the client leaves part way, the reply so far is still saved. If Gemini fails, the message isn't kept, so it can be sent again. `GET /api/assistant/status` tells the portal whether the assistant is set up; when it isn't, the button and the brief are hidden and the AI endpoints answer 503.

It runs on the [Google Gen AI SDK](https://github.com/googleapis/js-genai) (`@google/genai`), on **Vertex AI** in your GCP project, or on a Gemini API key:

1. **Vertex AI (recommended).** In the [Cloud Console](https://console.cloud.google.com/vertex-ai), pick the project (billing enabled) and enable the **Vertex AI API**.
   - Locally: run `gcloud auth application-default login`, then set `GOOGLE_GENAI_USE_VERTEXAI=true` and `GOOGLE_CLOUD_PROJECT=<project-id>` in the root `.env`.
   - Deployed (Vercel, which has no Google identity): create a service account with the **Vertex AI User** role (`roles/aiplatform.user`) and a JSON key, then paste the key as one line into `GOOGLE_APPLICATION_CREDENTIALS_JSON`. The project is taken from the key if `GOOGLE_CLOUD_PROJECT` isn't set. On Cloud Run or GKE, use the attached service account instead (Application Default Credentials) and leave the variable unset.
   - `GOOGLE_CLOUD_LOCATION` defaults to `global`.
2. **Gemini API key (fallback).** Create a key in [Google AI Studio](https://aistudio.google.com/apikey) and set `GEMINI_API_KEY`. It is used only when `GOOGLE_GENAI_USE_VERTEXAI` isn't `true`.
3. Optional: `ASSISTANT_MODEL` (default `gemini-3.8-flash`), `ASSISTANT_CHAT_MAX_TOKENS` (default `200000`, AI chat's limit per chat). Restart the backend after changing any of these.

The backend logs which one it uses on startup (`AI assistant on Vertex AI with …`).

## Health check: `GET /api/health`

If the portal shows **"All systems operational"**, then:

1. **Portal → Backend**: the portal loaded the report through `/api/health` (a Next.js rewrite forwards it to the backend).
2. **Backend → Database**: the backend inserted a row into `health_checks` and read it back (a real write + read, not just a ping).
3. **Backend → Portal**: the backend reached the portal over HTTP (`PORTAL_URL`).

Returns `200` when everything is up and `503` when anything is down (same body shape).
The backend decides every status, label and message; the portal just displays them.
