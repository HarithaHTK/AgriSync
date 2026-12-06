# Architecture

The backend holds the business logic, so the app stays thin: fetch, show, collect input, send.

```
Screen / widget        shows state, sends user actions
      ↓
Controller (Riverpod)  loads data, runs actions, holds screen state
      ↓
Repository             the only code that calls the API; turns failures into AppFailure
      ↓
Generated API client   from docs/openapi.yaml
```

There is no separate "domain" layer and there are no use-case classes. They would only repeat the backend.

## Packages

| Need | Package |
|---|---|
| UI | `material_ui` |
| State and dependency injection | `flutter_riverpod`, with hand-written providers (no Riverpod code generation) |
| Navigation | `go_router` |
| HTTP | `dio`, `retrofit` |
| API client generation | `swagger_parser`, `retrofit_generator`, `json_serializable`, `build_runner` (dev) |
| Session token | `flutter_secure_storage` |
| Text and formatting | `flutter_localizations`, `intl` |
| Test doubles | `mocktail` (dev) |

Add these only when their task comes up: `firebase_messaging`, `mobile_scanner`, `google_maps_flutter`, `geolocator`.

## Folders

```
lib/
  main.dart                 starts the app, nothing else
  app/
    app.dart                MaterialApp.router, themes, localization
    router.dart             routes and the signed-in redirect
    role_shell.dart         bottom navigation; tabs depend on the role
  core/
    api/
      generated/            generated, never edited
      api_providers.dart    dio, interceptors, API client provider
      app_failure.dart      the one error type the UI sees
    auth/                   token storage, session controller
    config/                 reads --dart-define values
    format/                 quantity, money and date formatting
    theme/                  colours, text styles, spacing, ThemeData
    widgets/                shared widgets
  l10n/app_en.arb           all user-facing text
  features/<feature>/
    data/                   <feature>_repository.dart
    application/            <feature>_controller.dart
    presentation/           screens, plus widgets/ used only here
test/                       mirrors lib/
```

Features: `auth`, `home`, `market`, `requests`, `offers`, `orders`, `stock`, `produce_plans`, `demands`, `locations`,
`notifications`, `profile`.

Build a feature once for all roles. Market, orders, stock and requests use the same endpoints for every role, so pass the
role in and show or hide actions. Don't create `seller_orders` and `supplier_orders`.

A feature may import `core/` but not another feature's `presentation/`. If two features share a widget, move it to
`core/widgets/`.

## State

- Use `AsyncNotifier` for data from the API and `Notifier` for local state such as filters. Keep state that belongs to
  one widget (a text field, an expanded row) in that widget.
- Screens switch on `AsyncValue` for loading, data and error. Keep showing existing data during a refresh.
- After a successful write, invalidate the providers it affects and let them refetch. Don't work out new totals or
  statuses in Dart. Accepting a request, for example, changes requests, the demand or offer, and orders.
- No optimistic updates. The server can refuse an action because someone else got there first.

## Navigation

- `go_router` with one shell per role and a separate stack for each tab. Tabs are listed in `product-scope.md`.
- A redirect sends signed-out users to `/login` and signed-in users away from it.
- Every detail screen has its own path with an id (`/orders/:id`) and can load from the id alone. Notifications and
  scanned codes open these paths directly.
- `ADMIN` users see a message that admin work is on the web portal, and a sign-out button.

## API client

Generated from `docs/openapi.yaml` and committed, so agents can read it and a build doesn't need the generator. This
setup was tried on the current spec with swagger_parser 2.4.0: it generated 253 files, and after `build_runner` the
analyzer found no issues.

`apps/mobile/swagger_parser.yaml`:

```yaml
swagger_parser:
  schema_path: ../../docs/openapi.yaml
  output_directory: lib/core/api/generated
  generation:
    root_api_class_name: AgriSyncApi
    http_client: retrofit
    serializer: json_serializable
```

Regenerate after any API change:

```bash
pnpm openapi                  # repo root: updates docs/openapi.yaml
cd apps/mobile
dart run swagger_parser
dart run build_runner build
```

- The generator warns about duplicate operation IDs. That is expected: clients are grouped by tag.
- Paths already include `/api`, so `API_BASE_URL` must not.

## Sign-in and session

The backend currently accepts only the `agrisync_session` cookie. Roadmap task B1 adds bearer tokens; do it before the
mobile sign-in.

- Keep the token in `flutter_secure_storage`. Never log it or put it in ordinary preferences.
- A dio interceptor adds `Authorization: Bearer <token>`.
- On start: no token goes to `/login`; otherwise call `GET /api/auth/me`. A network failure is not a sign-out.
- A 401 on any call clears the token and all cached user data, then goes to `/login`.

## Errors

Repositories turn every failure into an `AppFailure`:

| Cause | Show |
|---|---|
| No connection or timeout | "Can't reach the server. Check your connection and try again.", with a retry |
| 400 | The server's messages, at the top of the form |
| 401 | Go to sign-in |
| 403, 404 | A short message and a way back |
| 409 | The server's message, then refetch: the data changed or a rule blocked the action |
| 5xx | "Something went wrong. Try again." |

The backend's `message` is either a string or a list of strings. Handle both. Its messages are written for users, so show
them as they are. They are in English only for now.

A 409 is sometimes a question. Recording a harvest smaller than what was already sold returns 409 until the request
includes `confirmShortfall: true`. Ask the user first, then send it.

After a timeout on a write, the server may have done the work. Refetch before offering to try again.

## Data formats

- **Business dates** (`2026-11-23`) are calendar days and arrive as strings. Never convert them between time zones.
- **Timestamps** are ISO 8601 in UTC. Convert to local time only for display.
- **Quantities** have up to 3 decimals and always show their unit. **Money** has 2 decimals and shows as `Rs. 1,250.00`.
- Show totals the API returns. Adding up prices on the phone can differ from the server by a cent.

Put all formatting in `core/format/`.

## Weak connections

- Set dio timeouts. Retry only GET requests, at most twice.
- List endpoints return every row today (paging is task B3). Use lazy lists, and don't load a list just to count it.
- Offline viewing (task 5.2): repositories save the last successful response for the main lists and show it with
  "Updated 10 min ago" when a refresh fails. Clear it at sign-out. Writes always need a connection.

## Configuration

Use `--dart-define`, read in `core/config/`. Anything in the app can be extracted, so never include a server secret.
Release builds use HTTPS only.

## Tests

| What | How |
|---|---|
| Formatting, error mapping | Unit tests |
| Controllers | Unit tests with a fake repository: success, failure, and what gets invalidated |
| Screens | Widget tests with provider overrides: loading, data, empty, error, plus the main action |
| Shared widgets | Widget tests, including text at 200% size |

Tests never call a real server.
