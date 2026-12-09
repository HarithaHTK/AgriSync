# Roadmap

Work from top to bottom. Each task is meant for one agent session and one pull request. Tick it when it meets "A task is
done when" in `AGENTS.md`. **B** tasks change the backend. The branch name follows each title.

## 0. Foundation

- [x] **0.1 Project setup.** `feat/mobile-setup`
  Add the packages and folders from `architecture.md`, stricter lints (strict casts, strict raw types), localization,
  and `API_BASE_URL`. Remove the counter demo.
  *Done when:* the app opens on a blank screen.
- [x] **0.2 Theme.** `feat/mobile-theme`
  All tokens from `design-system.md`, light and dark.
  *Done when:* no colour or size is set outside `core/theme/`, and a test checks the contrast of each text pair.
- [x] **0.3 Shared widgets.** `feat/mobile-shared-widgets`
  Main button with a busy state, status chip, list row, label and value pair, empty state, error with retry, loading
  rows, quantity field, date field, confirm sheet. Add a debug-only gallery screen showing them all.
  Approved by the owner.
  *Done when:* **the owner has approved gallery screenshots in light and dark.** Don't start feature screens before
  this.
- [x] **0.4 API client.** `feat/mobile-api-client`
  Generator config, generated code, dio setup, `AppFailure`, formatting helpers.
  *Done when:* tests cover every row of the error table, and both string and list messages.

## 1. Account

- [x] **B1 Bearer tokens.** `feat/api-bearer-tokens`
  Let `AuthGuard` accept `Authorization: Bearer` as well as the cookie, and give the app its token at sign-in and
  registration without exposing it in the portal's responses. Sign-out and change password must work with either.
  Sessions last 7 days with no renewal; propose a longer or renewing session for mobile. The MCP server already uses
  bearer tokens (`agsk_…`, `agso_…`) that may only read insights: they must not work as a mobile session.
  *Done when:* the portal works as before, and tests cover both ways of signing in.
- [x] **1.1 Sign in and session.** `feat/mobile-sign-in`
  Needs B1. Email and password. "Forgot password?" says an AgriSync admin can reset it, with no email address or phone
  number.
  *Done when:* the session survives a restart, a 401 returns to sign-in, and opening the app offline doesn't sign out.
- [x] **1.2 Register.** `feat/mobile-register`
  Name, email, password, and buyer, seller or supplier, each explained in one line.
- [x] **1.3 Role tabs, More and Profile.** `feat/mobile-role-tabs`
  Tabs from `product-scope.md`. Admins see the web portal message.

## 2. Supplier can sell

The first version worth putting in a farmer's hands.

- [x] **2.1 Market: needs.** `feat/mobile-market-needs`
  List, search by product, detail, send a supply request.
- [x] **2.2 My requests.** `feat/mobile-my-requests`
  Both kinds of request in one list, with withdraw.
- [x] **2.3 My produce.** `feat/mobile-my-produce`
  List, add a crop, update its status, record a harvest.
  *Done when:* a short harvest asks for confirmation before sending `confirmShortfall`.
- [x] **2.4 My offers.** `feat/mobile-my-offers`
  Sell a crop before harvest; edit and close offers.
- [x] **2.5 Requests received.** `feat/mobile-requests-received`
  Accept and reject for both kinds of request.
  *Done when:* a request someone else already handled shows the server's message and refreshes.
- [x] **2.6 My stocks.** `feat/mobile-my-stocks`
  Lots, inspect, sell from a lot, discard. Find a lot by typing its code.
- [x] **2.7 Orders.** `feat/mobile-orders`
  List, detail, assign stock with a preview, mark delivered, cancel, at-risk notice.
- [x] **2.8 Home.** `feat/mobile-home`
  The to-do list, built from existing endpoints. If it needs many calls, propose a summary endpoint.
- [x] **B8 Home summary.** `feat/api-home-summary`
  `GET /home`: one call for what Home shows, in place of five. See `features/home.md`.
- [x] **2.8a Home from one call.** `feat/mobile-home-summary`
  Needs B8. Adds harvests coming up, what the market is short of, and weather warnings.
- [x] **B9 Assistant knows the app.** `feat/api-assistant-mobile`
  Chat accepts `client: MOBILE`, so it explains things by the app's screens. When a screen is added, update
  `apps/backend/src/assistant/mobile-app.ts`.
- [x] **2.8b Assistant.** `feat/mobile-assistant`
  Needs B9. A button on Home opens a chat that can read the person's own data. See `features/assistant.md`.
- [x] **2.8c Today's brief.** `feat/mobile-brief`
  Needs 2.8b. The day's headline at the top of Home; tapping it shows the rest. See `features/brief.md`.
- [ ] **2.9 Try it with real farmers.** Owner task: watch three to five suppliers use it, and fix what confuses them before
  going on. Skipped for now (owner, 8 December): section 3 started without it.

## 3. Seller can source

- [x] **3.1 Market: produce.** `feat/mobile-market-produce`
  Stock and upcoming harvests; request part of an offer for an order or for stock.
- [x] **3.2 Sourcing an order.** `feat/mobile-order-sourcing`
  Progress, add a supplier piece, ask the market for the rest.
- [x] **3.3 Receiving.** `feat/mobile-receiving`
  Incoming supply, into stock or straight to an order.

## 4. Buyer can buy

- [x] **4.1 Demands.** `feat/mobile-demands`
  Create, choose who sees it, publish, follow progress.
- [x] **4.2 Request produce for a demand.** `feat/mobile-demand-requests`
  Adds the buyer's path to 3.1.
- [x] **4.3 Receive and inspect.** `feat/mobile-buyer-receiving`
  Mark as supplied, then go straight to inspecting the new lot.

## 5. Ready for daily use

- [x] **B2 Notifications API.** `feat/api-notifications`
  Stored notifications, inbox endpoints and a switch per category, as in `features/notifications.md`. No Firebase yet.
- [x] **5.1 Notifications.** `feat/mobile-notifications`
  A bell with the unread count on Home, the list, and the settings. Tapping one opens the right screen. Needs B2.
- [x] **5.4 Polish: the look.** `feat/mobile-polish-look`
  Grouped rows, rounder corners, large tab titles, stronger quantities, softer fields and search (M40).
- [x] **5.5 Polish: screens and feel.** `feat/mobile-polish-look`
  Detail screens led by the key figure, empty screens with an icon and a next step, Profile order, arrows on More and
  Profile rows, notifications by day. Content that fades in, bars that fill, handles on sheets (M41). No vibration.
- [x] **5.6 The web portal's tabs.** `feat/mobile-portal-tabs`
  Market, Orders and My stocks have the portal's tabs, in its order (M42). New tabs list only; Allocate points to the
  web portal. My offers moves to My stocks' On market.
- [x] **5.9 Weather and charts on Home.** `feat/mobile-home-charts`
  The portal's weather card and home page charts (M43, M44). Left out: sellers' sales tiles, until the API sends them.
- [ ] **5.7 Manual requests.** `feat/mobile-trade-requests`
  Answer received manual (trade) requests, and My requests as Selling and Buying with Market and Manual in one list,
  as on the web portal.
- [ ] **5.8 Add stock by hand.** `feat/mobile-add-stock`
  `POST /stock/lots`, into In stock, Extra or Waste for buyers and In stock, Incoming or Waste for sellers and suppliers.
- [ ] **B8 Push notifications.** `feat/api-push`
  Register devices, send the stored notifications through Firebase, and run the reminders on a daily job. In the app,
  ask for permission after the first request is sent, not at first launch. Needed before release (M5).
  *Owner:* create the Firebase project.
- [ ] **B3 Paging.** `feat/api-paging`
  Optional paging on feed, offers, orders, lots, requests and demands. Without the new parameters the response stays
  the same, so the portal keeps working.
- [ ] **5.2 Offline viewing.** `feat/mobile-offline-viewing`
  Saved copies of the main lists, as in `architecture.md`.
- [ ] **B4 Safe repeats.** `feat/api-idempotency`
  An idempotency key on calls that create or accept something, and a fix for OUT-02 (duplicate requests) in
  `docs/qa/bug-report.md`.
- [ ] **B5 Date checks on the server.** `fix/api-date-checks`
  Fixes OUT-04, so the app doesn't need its own rules.
- [x] **5.3 Locations.** `feat/mobile-locations`
  Save a place using the phone's position or a pin on the map (M45). *Owner:* a Google Maps key restricted to the
  app (package `com.agrisync.agrisync`), passed with `--dart-define=MAPS_API_KEY=...`.

## 6. Release on Android

- [ ] **B6 Account deletion.** `feat/api-account-deletion`
  Users can't delete their own account today, and Google Play requires it for apps that offer sign-up. Refuse while
  the person has an order, as seller or as buyer, that isn't delivered or cancelled, and list what is open. Write a
  spec first: deleting must not remove records other people rely on.
- [ ] **6.1 Delete account screen.** `feat/mobile-delete-account`
  In Profile, with the open orders listed when it's refused. Needs B6.
- [ ] **B7 Minimum app version.** `feat/api-min-app-version`
  An endpoint that lets old versions ask the user to update.
- [ ] **6.2 Release build.** `chore/mobile-release`
  Done: the name, and the icon and launch screen (from the portal's icon, redrawn with `swift tool/make_icons.swift`;
  the source is only 202 pixels wide, so get a 1024 pixel one before publishing).
  Left: signing, HTTPS address, privacy policy, crash reporting.
  The register form's "Privacy Policy" link says it isn't available yet: point it at the real policy.
  *Owner:* confirm the app id. It is `com.agrisync.agrisync` and can't change once published.

## When someone needs it

- [ ] **Scan lot codes.** `feat/mobile-scan-lots`
  Add a QR code to the portal's printed label and a scanner to My stocks. Do this only once people are known to print
  and use the labels. Until then, they type the code (2.6).
