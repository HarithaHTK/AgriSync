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
| HTTP | `dio` |
| API client generation | `swagger_parser` (dev) |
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
      server_events.dart    reads answers that arrive as they are written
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

Features: `auth`, `home`, `assistant`, `market`, `requests`, `offers`, `orders`, `stock`, `produce_plans`, `demands`, `locations`,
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

Generated from `docs/openapi.yaml` as plain Dart on top of `dio`, and committed, so agents can read it and a build doesn't
need the generator. The settings, with reasons, are in `swagger_parser.yaml`. Admin, health and MCP endpoints are left out.

Regenerate after any API change. `tool/check.sh` fails if you forget:

```bash
pnpm openapi                  # repo root: updates docs/openapi.yaml
cd apps/mobile
dart run swagger_parser
```

- **Import one file:** `core/api/generated/agri_sync_api.dart` has the client and every model.
- **Methods are named after their paths:** `GET /api/offers/mine` is `api.produceOffers.getOffersMine()`, and
  `POST /api/orders/{id}/stock` is `api.orders.postOrdersByIdStock(id: …)`.
- **Statuses can be unknown.** A value added to the backend later arrives as `SellerOrderStatusUnknown`, not as an error.
  Compare with `SellerOrderStatus.ready`, and always handle the unknown case.
- **In an update, leave out what didn't change.** Some fields can also be cleared. They take a record:
  `plantingDate: (value: null)` clears the date, and leaving `plantingDate` out keeps it.
- The generator warns about duplicate operation IDs. That is expected.
- Paths already include `/api`, so `API_BASE_URL` must not.

A repository wraps each call in `apiCall`, which turns every error into an `AppFailure`:

```dart
final ordersRepositoryProvider = Provider<OrdersRepository>(
  (ref) => OrdersRepository(ref.watch(apiProvider)),
);

class OrdersRepository {
  OrdersRepository(this._api);

  final AgriSyncApi _api;

  Future<List<SellerOrder>> list() => apiCall(_api.orders.getOrders);

  Future<SellerOrder> markDelivered(String id) => apiCall(
    () => _api.orders.patchOrdersById(
      id: id,
      body: const UpdateOrderRequest(status: SellerOrderStatus.delivered),
    ),
  );
}
```

The assistant's endpoints that end in `/stream` send Server-Sent Events, which the generated client can't read. Use
`serverEvents` for those. It fails with an `AppFailure` too.

## Sign-in and session

Sign-in sends `client: MOBILE`, so the backend returns a bearer token in the body instead of setting the portal's cookie
(roadmap task B1). Mobile sessions last 30 days and the server renews them while the app is used.

- **Where:** `core/auth/session_store.dart` keeps the token and the last user the server returned in
  `flutter_secure_storage`. Never log the token or put it in ordinary preferences.
- **Adding it to requests:** `AuthInterceptor` adds `Authorization: Bearer <token>`.
- **On start:** no token goes to `/login`; otherwise `GET /api/auth/me`. A network failure or server fault is not a
  sign-out: the app carries on as the saved user. With a token but no saved user and no connection, the start screen
  offers a retry.
- **A 401 on any call** clears the token and goes to `/login`, but only if that token is still the saved one, so a late
  answer for an old session can't end a new one. The sign-in call itself is the exception: 401 means a wrong email or
  password, and the screen shows the server's message.
- **Signing out** tells the server, and clears the phone even if the server can't be reached.
- `sessionProvider` (`core/auth/session_controller.dart`) holds the signed-in `User?`. The router redirects on it.

## Errors

Repositories turn every failure into an `AppFailure` (`core/api/app_failure.dart`). Show `failure.messages(l10n)`, and use
`failure.kind` to decide what happens next:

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

Use `context.format` to show quantities, money and dates, `parseDay` and `dayToApi` for business dates, and `parseDecimal`
for what was typed into a `NumberField`. They are in `core/format/`.

## Weak connections

- The API client repeats a GET when the connection drops, at most twice. It never repeats a write or a timeout.
- Riverpod's own retry (up to ten times by default) is switched off in `main.dart`. Do the same in tests that create a
  `ProviderContainer` and expect a failure.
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
