# Bug report

Every issue found in the QA pass. "Reproduced" means a scenario in `qa-scenarios.md` failed against the running app
on `main` before the fix and passes after it. Severity: **Critical** (data corruption or selling what doesn't exist),
**High** (wrong business outcome or inventory), **Medium** (inconsistency with a workaround), **Low** (cosmetic or
hardening).

Paths are relative to `apps/backend/src` unless noted.

---

## Fixed

### BUG-001 — One future harvest could be sold several times over
- **Stakeholder:** supplier (and every buyer/seller who bought it). **Severity:** Critical. **Type:** business logic.
- **Steps:** supplier plans 500 kg of tomatoes → creates an offer of 400 kg from the plan → creates a second 400 kg
  offer from the same plan; or PATCHes a 300 kg plan offer to 900 kg; or lowers the plan to 300 kg while 450 kg is
  offered across two offers.
- **Expected:** offers of a plan can together promise at most its expected harvest.
- **Actual:** all three succeeded (201/200). Each offer was checked alone (`offers.service.ts` create), PATCH had no
  plan check, and lowering the plan compared against the *largest* single offer (`Math.max`), not the total.
- **Impact:** buyers commit to produce that will never exist; the core future-planning promise breaks.
- **Fix:** `produce-plans/plan-capacity.ts` (sum of promises: open/draft = quantity, closed = taken);
  `OffersService.checkPlanOffer` on create, quantity change and reopen; `ProducePlansService.update` on lowering;
  all under a lock on the plan row.
- **Tests:** S1.2, S1.3, S1.4; unit `plan-capacity.test.ts`.

### BUG-002 — Harvest delays didn't reach the market; offers could be on sale before harvest
- **Stakeholder:** buyer, seller. **Severity:** High. **Type:** incomplete workflow.
- **Steps:** delay a plan's harvest from day 60 to 75; or create a plan offer available tomorrow for a crop harvested
  in 40 days.
- **Expected:** offer dates follow the harvest; can't be on sale before it.
- **Actual:** offer kept day 60; tomorrow's offer accepted.
- **Fix:** plan update moves the dates of its offers still on sale; `checkPlanOffer` refuses `availableFrom` before
  `harvestFrom`. **Files:** `produce-plans/produce-plans.service.ts`, `offers/offers.service.ts`. **Tests:** S1.5, S1.10.

### BUG-003 — Crop failure / short harvest left deals silently in place
- **Stakeholder:** buyer, seller, supplier. **Severity:** High. **Type:** incomplete workflow.
- **Steps:** sell 400 kg of a 500 kg plan; harvest 300 kg. Or sell 50 kg and mark the crop FAILED, then reopen its offer.
- **Expected:** shortfall needs confirmation; both sides see deals at risk; failed crops can't be put back on sale.
- **Actual:** harvest of 300 kg accepted silently; no flag anywhere; offer of a failed crop reopened (200).
- **Fix (decision D3):** 409 unless `confirmShortfall`; `planRisk` on offer requests and orders, `committed`/`risk`
  on plans; reopening offers of FAILED/HARVESTED crops refused; portal confirmation checkbox and red tags.
- **Files:** `produce-plans/*`, `offers/offers.service.ts`, `orders/orders.service.ts`, portal `produce-plans/*`,
  `offers/*`, `orders/*`. **Tests:** S1.7, S1.9, S1.12.

### BUG-004 — Harvested produce stayed on sale twice (plan offer + lot)
- **Stakeholder:** supplier, buyers. **Severity:** High. **Type:** business logic.
- **Steps:** harvest a plan whose offer is open; request from the offer.
- **Expected:** after harvest the lot is the stock that sells; pre-harvest offers close.
- **Actual:** offer stayed OPEN and requestable while the full harvest was also a sellable lot.
- **Fix:** harvest closes the plan's offers and cancels their pending requests (accepted deals are filled from the lot).
  **Files:** `produce-plans/produce-plans.service.ts`. **Tests:** S1.8.

### BUG-005 — Market couldn't show upcoming supply
- **Stakeholder:** buyer, seller. **Severity:** High. **Type:** missing capability (core requirement).
- **Actual:** market offers had no crop status or harvest window; nothing distinguished "growing" from "in the cold room".
- **Fix:** offer DTO `plan` (status, harvest window, expected) and `upcoming`; `GET /offers?availability=now|upcoming`;
  portal "Available now / Upcoming harvest" filter and "Pre-harvest · Growing · harvest <date>" tag.
- **Files:** `offers/offers.service.ts`, `offers/dto/offer.dto.ts`, portal `offers/market-view.tsx`, `offer-utils.ts`.
  **Tests:** S1.1; portal render check (qa-scenarios UI-1).

### BUG-006 — Double-clicked accept created duplicate deals
- **Stakeholder:** all. **Severity:** Critical. **Type:** concurrency.
- **Steps:** buyer requests 40 kg of a farmer's offer for a demand; farmer's accept fires 3 times at once.
- **Expected:** one deal.
- **Actual:** all three returned 201; the hotel got **3 supplies** and the farmer **3 orders** (120 kg committed for
  40 kg taken). The request was read then written without a guard.
- **Fix:** accept locks the offer then the request and re-reads before acting. **Files:** `offers/offers.service.ts`,
  `common/lock.ts`. **Tests:** S6.1.

### BUG-007 — Expired produce could still be sold
- **Stakeholder:** buyers. **Severity:** High. **Type:** missing validation.
- **Steps:** request an offer (or a buyer's excess lot offer) while fresh; let it pass its end date / best-before; accept.
- **Expected:** refused.  **Actual:** accepted (201). Expiry was checked only when sending.
- **Fix:** `accept()` re-checks expiry, audience and crop status. **Tests:** S5.1, S5.3.

### BUG-008 — Stock offers could be kept on sale past best-before
- **Stakeholder:** buyers. **Severity:** High. **Type:** missing validation.
- **Steps:** list excess from a lot (best-before day 3); PATCH `availableUntil` to day 30 or null.
- **Actual:** both accepted. **Fix:** offer update caps `availableUntil` at the lot's best-before and refuses removing it.
  **Tests:** S5.2.

### BUG-009 — Accepted commitments didn't reduce what a demand still needed
- **Stakeholder:** buyer, sellers. **Severity:** High. **Type:** business logic.
- **Steps:** hotel accepts seller 1 for 120 of 200 kg.
- **Expected:** post shows 80 kg still needed; seller 3 can't offer 150 kg.
- **Actual:** post still showed 200 kg; every accepted request was a PENDING supply, which the feed didn't count.
- **Fix (D7):** feed counts PENDING supplies created by accepted requests/off-market deals. **Files:**
  `feed/feed.service.ts`, `supply-demand/demand.mapper.ts`. **Tests:** S2 step 2, S3.1.

### BUG-010 — Concurrent actions could overcommit or contradict
- **Stakeholder:** all. **Severity:** High. **Type:** concurrency.
- **Reproduced:** two 150 kg accepts on a 200 kg demand both succeeded (S6.3); two 60 kg pieces on a 100 kg order both
  succeeded (S6.5); a racing deliver and cancel both returned 200 (S6.6); two accepts racing for one offer deadlocked
  and the loser got a 500 (S6.2).
- **Fix:** lock-then-read on the demand/order/request (`common/lock.ts`) for accepts, piece add/edit/remove and order
  status changes; one global lock order; deadlocks become 409 (`common/concurrency.filter.ts`).
- **Files:** `supply-requests/supply-requests.service.ts`, `orders/orders.service.ts`, `offers/offers.service.ts`,
  `app.setup.ts`. **Tests:** S6.2, S6.3, S6.5, S6.6.

### BUG-011 — Cancelling an order left the buyer's demand covered
- **Stakeholder:** buyer, suppliers. **Severity:** High. **Type:** incomplete workflow.
- **Steps:** hotel accepts seller for 100 kg; seller cancels the order.
- **Expected (D2):** buyer's supply cancelled, demand reopens, open pieces/supplier orders cancelled.
- **Actual:** buyer's supply stayed PENDING and kept blocking the demand; pieces stayed CONFIRMED.
- **Fix:** `OrdersService.cancelCascade`. **Tests:** S3.4.

### BUG-012 — Orders could be delivered with nothing sourced
- **Stakeholder:** buyer. **Severity:** High. **Type:** missing validation.
- **Steps:** accept a 70 kg order; mark it DELIVERED with no pieces or stock.
- **Actual:** 200, buyer got a 70 kg lot of nothing. **Fix:** DELIVERED requires pieces + stock ≥ quantity. **Tests:** S3.5.

### BUG-013 — Demands could be cut below / deleted under commitments
- **Stakeholder:** seller. **Severity:** High. **Type:** missing validation.
- **Steps:** with 150 kg committed, reduce a 200 kg demand to 100 kg; or delete a demand a seller has an open order for.
- **Actual:** both succeeded; the deleted demand orphaned the seller's order (it could only be cancelled).
- **Fix:** `SupplyDemandService.updateDemand`/`removeDemand` guards under a demand lock. **Tests:** S3.3, S3.6.

### BUG-014 — Buyers could supply other buyers' demands
- **Stakeholder:** buyer. **Severity:** Medium. **Type:** business rule (docs said view only).
- **Steps:** buyer 3 sends a supply request on buyer 1's demand post (default audience includes BUYER).
- **Actual:** 201; accepting would create a "seller order" owned by a buyer. **Fix (D8):** `canRequestOn`. **Tests:** S3.2.

### BUG-015 — Batches released smallest-first, not FEFO
- **Stakeholder:** seller, buyer. **Severity:** High (waste). **Type:** business rule (decision D1).
- **Steps:** seller holds 30 kg (best-before 12 days) and 80 kg (best-before 3 days); assign 20 kg.
- **Actual:** took the 30 kg batch, leaving the 3-day batch to rot. **Fix:** FEFO then FIFO in
  `stock/stock-allocation.ts`; wording updated in API docs and portal. **Tests:** S4.2, S4.5, unit `stock-allocation.test.ts`.

### BUG-016 — A farmer supplying part of a seller's order never drew down its stock
- **Stakeholder:** supplier. **Severity:** High. **Type:** incomplete workflow (found during the live chain S2).
- **Steps:** farmer A (100 kg in stock) supplies 100 kg to a wholesaler's order post; seller accepts and delivers.
- **Expected:** farmer A's stock is 0.
- **Actual:** still 100 kg. Only a piece appeared on the seller's order; the farmer had no order to fill.
- **Fix (D10):** accepting creates an order for the supplier tied to the piece; order terms understand pieces
  (`common/order-terms.ts`), the portal shows "On the seller's order" (`buyerPieceStatus`) instead of "buyer removed";
  delivering writes the supplier's lot codes onto the seller's piece. **Tests:** S2 traceability, S7.3.

### BUG-017 — Batch cost read two ways; unknown cost valued at 0
- **Stakeholder:** seller, supplier. **Severity:** Medium. **Type:** financial integrity.
- **Actual:** order margins ignored a stock-demand supply's price (`orders.service.ts lotPrice`); finance valued
  unpriced lots (e.g. own harvest) at 0 with no flag, overstating profit.
- **Fix:** `stock/lot-cost.ts` used by both; finance `costKnown` and `totals.unpricedLots`; portal note. **Tests:** S4.6, S2 step 6.

### BUG-018 — Unsold stock on an expired market post was reported as "on the market", not waste
- **Stakeholder:** buyer, seller (finance). **Severity:** Medium. **Type:** financial integrity (found by S8.4).
- **Steps:** list 20 kg of a 30 kg lot on the market; the lot passes best-before (the post ends with it).
- **Expected:** finance shows 30 kg wasted, 0 on the market.
- **Actual:** 20 kg still "on the market" (`onMarket`/`onMarketCost`), understating waste.
- **Fix:** finance counts an expired post's unsold quantity as wasted. **Files:** `stock/stock.service.ts` (finance). **Tests:** S8.4.

### BUG-019 — Wasting a spoiled lot left its market portion on sale
- **Stakeholder:** buyers. **Severity:** High. **Type:** business logic (found by S8.6).
- **Steps:** list 30 kg of a 50 kg lot; 10 kg sells, 5 kg is requested; mould is found and the lot is wasted.
- **Expected:** the unsold 20 kg comes off the market and is wasted with the rest; the pending request is cancelled;
  the 10 kg already sold stays sold.
- **Actual:** only the 20 kg in the lot was wasted; the post stayed OPEN selling 20 kg of the mouldy batch.
- **Fix (D16):** `StockService.waste` takes back unsold market stock (cancelling pending requests) before wasting.
  **Tests:** S8.6.

### BUG-020 — A buyer's excess-stock sale couldn't be delivered (regression of BUG-012's fix), and its margin ignored cost
- **Stakeholder:** buyer selling excess, buyer receiving it. **Severity:** High. **Type:** regression + financial integrity
  (found by the market-clearing run M1 and S2 step 9).
- **Steps:** hotel lists 80 kg excess from a lot; supermarket buys 50 kg; hotel marks its order delivered.
- **Expected:** delivered (the 50 kg was set aside from the lot when listed); cost = what the hotel paid for the lot.
- **Actual:** after BUG-012's "deliver only when sourced" rule, delivery was refused (0 of 50 kg sourced), so the
  supermarket's demand could never be fulfilled. Before it, delivery worked but the order showed cost 0 (margin = full
  revenue, when the hotel actually sold below cost).
- **Fix (D18):** stock set aside on the market post a deal came from counts as sourced (`common/order-fill.ts
  fromMarketPostMilli`, used everywhere an order's fill is computed); order cost uses that lot's purchase price; the
  receiving buyer's lot notes the seller's lot code. **Tests:** S2 step 9, S9 M1.

---

## Outstanding (not fixed in this pass)

| ID | Title | Severity | Notes / workaround |
|---|---|---|---|
| OUT-01 | No automatic expiry job | Medium | Expired offers stay OPEN (flagged `expired`) until touched; they can't be requested or accepted. A nightly job closing them would tidy lists. |
| OUT-02 | Duplicate-request checks are read-then-create | Low | Two identical requests sent at the same instant can both be created; the poster can only accept what's available, so no oversell. Add a partial unique index on PENDING requests. |
| OUT-03 | `retarget` of an offer request isn't guarded | Low | `offers.service.ts retarget` re-points a pending request without re-checking offer status/expiry or a status guard. |
| OUT-04 | Delivery date not validated server-side | Low | Request/plan dates aren't checked against the offer's availability window or "not in the past"; the portal checks some. |
| OUT-05 | Receiving a piece into stock assigns an uninspected lot to the order | Medium | `seller-stock.service.ts receive (PIECE, STOCK)` skips inspection/expiry for the cross-dock case; intended "pass-through" but bypasses the quality gate. |
| OUT-06 | Deleting a demand leaves consumption records of its SUPPLIED supplies | Medium | `removeDemand` cascades supplies but not their consumption records/prices (unlike `removeSupply`). Mitigated: demands with live orders can no longer be deleted. |
| OUT-07 | Editing a linked supply drifts from the seller's order | Medium | A buyer can change quantity/price of a supply created by an accepted request; the order keeps the request's terms. |
| OUT-08 | Order money uses floats | Low | `toOrderDto` multiplies `toNumber()` values then rounds to cents; finance uses the same approach. Use Decimal end to end. |
| OUT-09 | `createLinkedSupply` unit check compares the demand with itself | Low | Trade-request `link` doesn't compare units with the target demand. |
| OUT-10 | Removed demand portions orphan their supplies | Low | Portions are hard-deleted; their supplies keep counting toward the total but no portion. |
| OUT-11 | Cross-module deadlocks possible on rare simultaneous actions | Low | Postgres breaks them; the user gets 409 "try again" (no partial writes). |
| OUT-12 | Shortfall resolution is manual | — (design) | By decision D3. A guided "allocate shortfall" flow is a future feature. |
| OUT-13 | A discard can't be undone | Medium | A mistaken discard/waste entry can't be corrected (no undo, unlike releases). Needs a reverse-waste action with an audit trail. |
| OUT-14 | Residue of pre-fix bugs in the dev database | — (data) | 7 demo demands are over-supplied (supplied > needed): duplicate orders created by BUG-006/010/013 during the baseline run on `main` were delivered by the clearing run. All were created before the fixes; none since. Reset the dev database for clean demo data. |
