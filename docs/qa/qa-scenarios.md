# QA scenarios

Every scenario was **executed** against the running app (backend :3001, Postgres) by signing in as demo users through
the real API. The automated versions live in `apps/backend/test/scenarios/` and are re-runnable:

```bash
pnpm --filter @agrisync/backend test:e2e   # needs the app running (pnpm dev)
```

"Before" is the result on `main` (`293dc86`); "After" is on `qa-and-bug-fixes`. Expiry scenarios simulate time
passing by moving dates into the past in the database (the API rightly won't let a user do that).

## Demo users

Registered via `POST /api/auth/register`, password `Demo@12345`. 9 of the 15 allowed; none existed before.

| Account | Role | Plays |
|---|---|---|
| buyer+1@demo.com | Buyer | Grand Hotel |
| buyer+2@demo.com | Buyer | Fresh Supermarket |
| buyer+3@demo.com | Buyer | Spice Restaurant |
| seller+1@demo.com | Seller | Lanka Wholesale |
| seller+2@demo.com | Seller | Central Distributors |
| seller+3@demo.com | Seller | Hill Traders |
| supplier+1@demo.com | Supplier | Nuwara Farm |
| supplier+2@demo.com | Supplier | Dambulla Growers |
| supplier+3@demo.com | Supplier | Jaffna Fields |

## Totals

| Run | Checks | Pass | Fail |
|---|---|---|---|
| Before (main), first pass | 47 | 20 | 27 |
| After (branch), first pass | 49 (+2 regression checks) | 49 | 0 |
| Waste + fulfilment pass, before its fixes | S8: 8, S9: 9 | S8: 6, S9: 7 | 4 (BUG-018, BUG-019, BUG-020 ×2) |
| **Final (branch)** | **66** | **66** | **0** |
| Unit tests (final) | 11 | 11 | 0 |

---

## S1 — Future produce planning (`s1-future-planning.e2e.test.ts`)

Stakeholders: supplier+1 (farmer), supplier+2, buyer+1 (hotel), seller+1 (wholesaler).

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S1.1 | Farmer plans 500 kg tomato (30 d), 300 kg carrot (45 d), 200 kg cabbage (60 d), puts each on the market; hotel and wholesaler browse | Both see them, flagged upcoming with crop status; `availability=upcoming` lists them, `now` doesn't | FAIL (no `upcoming`/`plan`) | PASS |
| S1.2 | 500 kg plan: offer 400 kg, then a 2nd offer of 400 kg | 2nd refused | FAIL (201) | PASS |
| S1.3 | 300 kg plan offer PATCHed to 900 kg | Refused | FAIL (200) | PASS |
| S1.4 | 250 + 200 kg offered on a 500 kg plan; lower plan to 300 kg | Refused | FAIL (200) | PASS |
| S1.5 | Harvest delayed day 60 → 75 | Offer available from day 75 | FAIL (stayed day 60) | PASS |
| S1.6 | Wholesaler buys 200 kg of a future 500 kg harvest for stock | Offer taken 200 / available 300; nothing in farmer's stock | PASS | PASS |
| S1.7 | 400 kg sold; harvest 300 kg | 409 without confirmation; with it, buyer sees `SHORTFALL` | FAIL (200, no flag) | PASS |
| S1.8 | Harvest a plan whose offer is open; hotel requests it | Offer CLOSED; request refused | FAIL (OPEN) | PASS |
| S1.9 | 50 kg sold; crop FAILED; reopen its offer | Reopen refused; buyer sees `FAILED` | FAIL (reopened) | PASS |
| S1.10 | Offer of a 40-day crop available tomorrow | Refused | FAIL (201) | PASS |
| S1.11 | Supplier+2 buys supplier+1's future pumpkins | Accepted | PASS | PASS |
| S1.12 | Hotel buys 60 kg of a crop for a demand; crop fails | Farmer's order shows `planRisk FAILED`; plan shows committed 60, risk FAILED | — (added) | PASS |

## S2 — Interconnected chain from the brief (`s2-interconnected-chain.e2e.test.ts`)

Stakeholders: hotel (buyer+1), supermarket (buyer+2), wholesaler (seller+1), farmers A/B/C (supplier+1/2/3).

| Step | Action | Expected | Before | After |
|---|---|---|---|---|
| 0 | Wholesaler buys 100 kg from farmer C @150 into stock, inspects | Lot of 100 kg | PASS | PASS |
| 1 | Hotel publishes a 200 kg demand to sellers + suppliers | Post needs 200 kg | PASS | PASS |
| 2 | Wholesaler finds it, offers 200 kg @220; hotel accepts | Order created; post needs 0 kg | FAIL (post still 200) | PASS |
| 3 | Wholesaler assigns its 100 kg | fromStock 100, unassigned 100 | PASS | PASS |
| 4–5 | Farmer A harvests 60 kg, buys 40 kg from farmer B, supplies 100 kg to the wholesaler's order post; accepted; **farmer A fills its own order from both lots and delivers** | Order fully assigned; farmer A has an order using 2 lots | PASS (but no farmer order existed) | PASS |
| 6 | Wholesaler receives the piece and delivers | Revenue 44 000; cost 100×150 + 100×160; margin 13 000; wholesaler lot used up | PASS | PASS |
| 7 | Hotel gets a 200 kg traceable lot, inspects it | Lot of 200 kg | PASS | PASS |
| 8 | Hotel uses 120 kg (FEFO release), lists 80 kg excess | Lot remaining 0, offer of 80 kg | PASS | PASS |
| 9 | Supermarket buys 50 kg of the excess for its demand; **hotel delivers** | Accepted; 30 kg left on offer; order sourced from the lot, cost 50×220, margin −1 000 (sold below cost); supermarket's demand FULFILLED; its lot notes the hotel's lot code | PASS (stopped at accept) | PASS (delivery part failed before BUG-020 fix) |
| trace | Farmer A's tomato stock after supplying 100 kg; wholesaler's piece notes | 0 kg; piece notes list farmer A's lot codes | FAIL (100 kg left) | PASS |

## S3 — Demand and order management (`s3-demand-orders.e2e.test.ts`)

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S3.1 | Sellers 1 & 2 offer 120 kg each on a 200 kg demand; hotel accepts seller 1; seller 3 offers 150 kg; hotel accepts seller 2 | Post shows 80 kg; seller 3 refused (400); seller 2 needs force (409) | FAIL (post 200) | PASS |
| S3.2 | Restaurant (buyer) requests to supply the hotel's demand | Refused | FAIL (201) | PASS |
| S3.3 | 150 kg committed; reduce 200 → 100 kg; then raise to 260 kg | Reduce refused; raise reopens 110 kg | FAIL (200) | PASS |
| S3.4 | Seller cancels an accepted 100 kg order | Buyer supply CANCELLED; post OPEN needing 100 kg; seller 2 can offer | FAIL | PASS |
| S3.5 | Deliver a 70 kg order with nothing sourced | Refused | FAIL (200) | PASS |
| S3.6 | Delete a demand a seller has an open order for | Refused | FAIL (204) | PASS |
| S3.7 | Accept a request the seller withdrew | Refused | PASS | PASS |

## S4 — Inventory and batches (`s4-inventory.e2e.test.ts`)

Stakeholders: seller+2, supplier+2, supplier+3.

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S4.1 | Buy carrots from 2 farmers @100 (30 kg, 12 d) and @130 (80 kg, 3 d) | Two lots, each with its own cost | PASS | PASS |
| S4.2 | Assign 20 kg to an order | Uses the 3-day lot (FEFO); cost 20×130 | FAIL (used 30 kg lot) | PASS |
| S4.3 | Assign 500 kg with ~110 kg in stock | Refused | PASS (409) | PASS |
| S4.4 | Pick an uninspected lot for an order | Refused | PASS | PASS |
| S4.5 | Discard 999 kg from a 30 kg lot; then 5 kg | Refused; then 25 kg left | FAIL (follow-on of S4.2) | PASS |
| S4.6 | Farmer's harvested lot in finance; seller's bought lot | `costKnown` false + `unpricedLots` ≥ 1; bought lot costKnown, 100 | — (added) | PASS |

## S5 — Marketplace freshness (`s5-marketplace-expiry.e2e.test.ts`)

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S5.1 | Request a farmer's offer; offer's end date passes; accept | Refused | FAIL (201) | PASS |
| S5.2 | Hotel lists excess from a lot (best-before day 3); extend end to day 30; remove end date | Both refused | FAIL (200) | PASS |
| S5.3 | Supermarket requests the hotel's excess; lot passes best-before; accept | Refused | FAIL (201) | PASS |
| S5.4 | Offer past its end date on the market; request it | Flagged expired; request refused | PASS | PASS |

## S6 — Concurrency (`s6-concurrency.e2e.test.ts`)

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S6.1 | Accept one 40 kg demand request 3× at once | One success; 1 supply; taken 40 | FAIL (3×201; 3 supplies, 3 orders) | PASS |
| S6.2 | Two 60 kg requests race for a 60 kg offer | One wins; loser gets a clean 400 | Partial (1 win, loser 500 deadlock) | PASS |
| S6.3 | Accept two 150 kg requests on a 200 kg demand at once | One wins | FAIL (both 201) | PASS |
| S6.4 | Accept and withdraw racing, ×5 | Always ACCEPTED+1 order or WITHDRAWN+0 | PASS | PASS |
| S6.5 | Add two 60 kg pieces to a 100 kg order at once | One wins | FAIL (both 201) | PASS |
| S6.6 | Deliver and cancel racing | Exactly one wins | FAIL (both 200) | PASS |
| S6.7 | Take back a market post 3× at once | Lot back to 50 kg, never more | PASS | PASS |

## S7 — Cross-role trading (`s7-cross-role.e2e.test.ts`)

| ID | Steps | Expected | Before | After |
|---|---|---|---|---|
| S7.1 | Seller 1 buys 30 kg from seller 3, receives into stock | Lot created | PASS | PASS |
| S7.2 | Restaurant buys 25 kg straight from a farmer's harvested lot; farmer assigns and delivers | Farmer lot 75 kg; restaurant lot notes carry the farmer's lot code | PASS | PASS |
| S7.3 | Farmer supplies 30 kg to a seller's off-market order post | Farmer gets its own order (tracking the seller's piece), fills it from stock (50 → 20 kg) | FAIL (no farmer order) | PASS |

## S8 — Waste (`s8-waste.e2e.test.ts`)

Stakeholders: supermarket (buyer+2), restaurant (buyer+3), seller+3, supplier+3. Every check also asserts the lot
balances: quantity = remaining + all releases not undone.

| ID | Steps | Expected | Result |
|---|---|---|---|
| S8.1 | 50 kg lot @120; discard 8 kg "bruised in transit" | Lot 42 kg; waste list shows 8 kg with reason, lot code, quality; waste cost 960; insights discarded 8, waste 16 % | PASS |
| S8.2 | Discard 0, −1, 11 kg of a 10 kg lot; discard with no reason | All refused (400) | PASS |
| S8.3 | Discard 5 kg, then the lot passes best-before; try to allocate and to list it; then waste it | Not released, not listable; finance 40 kg wasted (5 + 35 expired); after waste still 40 (no double count), waste cost 4 000; waste list 35 "Past best-before" + 5 "split skins" | PASS |
| S8.4 | List 20 of 30 kg on the market; lot passes best-before | 0 on market, 30 kg wasted | FAIL → fixed (BUG-018) → PASS |
| S8.5 | Same, then take the expired post back and waste the lot | Lot back to 30 kg, then 30 kg wasted | PASS |
| S8.6 | 30 of 50 kg on market; 10 kg sold, 5 kg pending; mould found → waste lot | Post CLOSED, available 0, taken 10; pending request CANCELLED; 40 kg wasted | FAIL → fixed (BUG-019) → PASS |
| S8.7 | Seller buys 40 kg, discards 15 kg overripe, assigns 30 kg to an order | Refused (25 kg left); 25 kg assigns; waste cost 15×300 | PASS |
| S8.8 | A full waste and two 15 kg discards race on a 20 kg lot | Remaining + wasted = 20 kg, never more | PASS |

## S9 — Demand fulfilment to FULFILLED (`s9-fulfilment.e2e.test.ts`)

| ID | Steps | Expected | Result |
|---|---|---|---|
| F1 | Hotel 100 kg demand → seller 1 agrees, sources from a local farm, delivers | Demand FULFILLED (100/100); post CLOSED; supply SUPPLIED with consumption record; hotel lot 100 kg | PASS |
| F2 | Hotel 200 kg: seller 1 agrees 120 kg, farmer 1 agrees 80 kg from its harvest; both deliver | Post needs 0 once both agreed; PARTIAL (120) after the first delivery; FULFILLED (200) after the second; farmer's harvest used up | PASS |
| F3 | Restaurant weekly demand in 3 portions (30/30/40, Mon/Wed/Fri): seller 1 takes portions 1–2, seller 2 portion 3 (45 kg refused) | Per-portion supplied [30,0,0] → [30,30,40]; FULFILLED | PASS |
| F4 | Supermarket 60 kg demand bought on the market: 40 kg from a farmer's offer, 20 kg from a seller's offer; both deliver | Further request refused once 60 kg agreed; FULFILLED | PASS (test corrected) |
| F5 | Hotel 100 kg delivered but 90 kg counted on arrival (supply corrected) | PARTIAL 90/100; post reopens for 10 kg; another seller fills it → FULFILLED | PASS |
| F6 | Seller 1 agrees 70 kg then cancels; seller 2 picks it up and delivers | Post back to 70 kg; FULFILLED; supplies CANCELLED + SUPPLIED | PASS |
| F7 | Restaurant holds 30 kg rice, needs 50 kg: preview shortfall 20 → demand for 20 → fulfilled → allocate 50 | Shortfall 20; FULFILLED; allocation covers 50 | PASS |
| F8 | Product needed on market insights before / after agreement / after delivery | 25 → 0 → 0 | PASS |
| M1 | **Market clearing:** every open order of all 9 demo users is sourced and delivered (or cancelled if its buyer cancelled); buyers record hand-noted deliveries; pending offers on demands are reviewed; every remaining need is published and fulfilled by a seller | No failed flow; every demo buyer demand FULFILLED; no OPEN demand post; no open order | FAIL (buyers' excess-sale orders undeliverable — BUG-020; test didn't review pending offers) → fixed → PASS |

After the final run the dev database holds 203 demo demands: **196 FULFILLED, 7 OVER**, 0 pending or partial; all 117
demand posts CLOSED; 271 orders delivered and 16 cancelled, none open. The 7 over-supplied demands were created during
the baseline run on `main` by BUG-006/010/013 (duplicate orders) before the fixes; see OUT-14.

---

## S14 — AI assistant (`s14-assistant.e2e.test.ts`)

Page-aware chat, sign-in greeting and the daily, market, Insights and Selling briefs on Gemini (`/api/assistant`). Run without Gemini configured, and
again with a deliberately invalid `GEMINI_API_KEY` to exercise the failure paths. A live Gemini run needs real
credentials (README → AI assistant); S14.4 then also checks the greeting, a chat answer that uses
`get_market_insights` on the Market insights page, and a cached brief.

| ID | Step | Expected | Result |
|---|---|---|---|
| S14.1 | Call status / greeting / chat / brief without a session | 401 | PASS |
| S14.2 | Chat with no messages, a `system` role, empty / 4,001-char text, 31 messages, a non-portal path, an unknown field | 400 each | PASS |
| S14.3 | Admin asks for the daily brief | 403 (no trading data) | PASS |
| S14.4 | Seller, Gemini not configured | status `enabled: false`; greeting, chat, brief → 503 | PASS |
| S14.5 | Seller, invalid Gemini key (manual) | status `enabled: true`; greeting falls back to "Hi Lanka! 👋 …"; chat and brief → 502 with a readable message | PASS |
| UI-A1 | Sign in as seller+1 (invalid key) | Assistant opens with the greeting and page suggestions; no repeat greeting after navigating; history kept | PASS (Playwright) |
| UI-A2 | Ask while Gemini fails | Error shown, question put back in the input | PASS (Playwright) |
| UI-A3 | Dashboard brief and a markdown answer (responses stubbed in the browser) | Brief card with headline + Market / Business / Stocks; Ask more sends a follow-up without the greeting; list, bold, italic and code render | PASS (Playwright) |
| UI-A4 | `/seller/insights/market` | Header says "Looking at: Market insights" | PASS |
| UI-A5 | Close the dashboard brief, reload, click the sparkle icon | Card shrinks to a sparkle icon; stays closed after reload with no brief request (no Gemini call); icon reopens it, loads the brief and focuses its close button | PASS (Playwright, brief stubbed) |
| S14.6 | `GET /assistant/market-brief` without a session, as admin, with the assistant off | 401, 403, 503 | PASS |
| S13.1+ | `list_market_offers` / `list_market_demands` over MCP as a new seller | Totals match `/api/offers?status=OPEN` and `/api/feed?status=OPEN` (open, not expired, still needed); no ids, requests or history; a bad `availability` is a tool error | PASS |
| UI-A6 | Market page as seller+1 and buyer+1 (brief stubbed) | Market brief above the tabs with demand, supply, prices, opportunities and watch; closes to a sparkle icon that stays after reload with no request; reopening loads it and focuses close; the dashboard brief keeps its own state | PASS (Playwright) |
| S14.7 | `GET /assistant/insights-brief/:tab` without a session, as admin, with a bad tab (`orders`), with the assistant off (each tab) | 401, 403, 400, 503 | |
| S14.4+ | Seller, Gemini configured: `insights-brief` for business, stocks, market, weather | `tab`, headline, three sections (key, label, text), ≤ 4 actions, watch; second call returns the same `generatedAt` | |
| UI-A7 | Each Insights tab as buyer+1, seller+1 and supplier+1 | Brief above the tab with headline, three sections, What to do and Watch out; closes to a sparkle icon per tab that stays after reload with no request; other briefs keep their own state | |
| S13.1+ | `list_my_orders` / `list_my_offers` / `list_my_requests` over MCP as a new seller; `list_my_produce_plans` as a seller; a bad `place` | Totals match `/api/orders`, `/api/offers/mine` and `/api/supply-requests/mine`; no ids or history; produce plans are a tool error ("suppliers only"); bad input is a tool error | PASS |
| S14.8 | `GET /assistant/selling-brief/:page` without a session, as admin, with a bad page (`business`), `produce` as a seller and a buyer, with the assistant off (stocks, orders, requests) | 401, 403, 400, 403, 503 | PASS |
| S14.4+ | Seller, Gemini configured: `selling-brief` for stocks, orders, requests | `page`, headline, three sections, ≤ 4 actions, watch; second call returns the same `generatedAt` | PASS |
| S14.9 | Supplier, Gemini configured: `selling-brief/produce` (manual, through the portal proxy) | Brief on harvests ahead, sold ahead and at risk, from `list_my_produce_plans` and `list_my_offers` | PASS |
| UI-A8 | My stocks, Orders, My requests as buyer+1, seller+1, supplier+1, and My produce as supplier+1 | Brief under the page header with headline, three sections, What to do and Watch out; closes to a sparkle icon per page that stays after reload with no request; Ask more opens the assistant with a selling question | |
| Build | `next build` of the portal | Compiles | PASS |

---

## UI checks (portal)

The Claude-in-Chrome browser tools were **not available** in this session, so the portal was checked by fetching the
server-rendered pages as each demo user (the pages server-render their client components). Interactive steps (clicking
the filter, ticking the shortfall box) were **not** exercised in a browser.

| ID | Page (user) | Expected | Result |
|---|---|---|---|
| UI-1 | `/dashboard/market?tab=produced` (buyer+1) | Pre-harvest tags with crop status and harvest date; availability filter present | PASS: 7 "Pre-harvest · Planned · harvest …" tags; "Now and upcoming" filter |
| UI-2 | `/supplier/orders/<piece order>` (supplier+2) | "On the seller's order" piece status, not "Removed" | PASS |
| UI-3 | `/supplier/orders/<at-risk order>` and `/supplier/orders` (supplier+1) | "Crop failed" tag | PASS |
| UI-4 | `/supplier/my-produce` (supplier+1) | Plans carry risk / committed | PASS (data present: 9 FAILED, 7 SHORTFALL); tags render under the non-default "finished" filter, not in the first render |
| UI-5 | Shortfall confirmation in the harvest dialog | Checkbox appears when harvest < sold | NOT RUN in a browser (typechecked; backend 409 path covered by S1.7) |
| Build | `next build` of the portal | Compiles | PASS |
