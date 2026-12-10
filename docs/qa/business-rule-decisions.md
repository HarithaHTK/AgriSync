# Business rule decisions

Rules the QA pass made explicit or changed. Decisions D1–D4 were confirmed by the product owner before
implementation; the rest are assumptions documented here so they can be challenged.

## D1. Stock is released first-expiry-first-out (FEFO), then first-in-first-out — *confirmed*

- **Before:** smallest batch first (to keep big batches whole for resale), ties by best-before.
- **Now:** earliest best-before first; ties go to the lot stocked first. Expired and uninspected lots are never used;
  best-before is checked against the day the stock is *needed*.
- **Why:** for perishables, smallest-first passes over a batch that expires tomorrow in favour of a smaller one that
  keeps for weeks, turning avoidable stock into waste (reproduced in S4.2).
- **Alternatives:** keep smallest-first; pure FIFO by stocked day. Manual lot picking (`lotIds`) remains available.
- **Code:** `apps/backend/src/stock/stock-allocation.ts`.

## D2. A seller cancelling an order cascades and reopens the buyer's demand — *confirmed*

- Stock assigned from the seller's lots returns to the lots (existing behaviour).
- The buyer's supply for it becomes CANCELLED, so the demand and its feed post reopen for other sellers.
- Pieces not yet received are cancelled, and each supplier's own order for its piece is cancelled (its stock returns);
  quantities taken from offers are released through the offer sync.
- A supplier cancelling its order for a piece cancels that piece on the seller's order, reopening it there.
- Delivered orders can't be cancelled (unchanged).
- **Alternative considered:** flag only and let people clean up by hand (rejected: the buyer's demand looked covered).
- **Code:** `OrdersService.cancelCascade` in `apps/backend/src/orders/orders.service.ts`.

## D3. Crop failure / harvest shortfall: flag at-risk and confirm, never auto-cancel — *confirmed*

- Harvesting less than what was already sold before harvest returns 409 unless `confirmShortfall: true`
  (the portal asks the farmer to tick a confirmation).
- Deals on a FAILED crop, or a crop harvested short of what was sold, carry `planRisk: "FAILED" | "SHORTFALL"` on
  both sides (requester's and poster's offer requests, the farmer's orders); plans show `committed` and `risk`.
- Nothing is cancelled automatically: people decide who gets what, cancel, or source elsewhere.
- **Alternative considered:** auto-cancel newest deals until commitments fit the harvest (rejected: real relationships
  are negotiated; which customer is shorted is a business choice).
- **Code:** `apps/backend/src/produce-plans/plan-capacity.ts` (`planRiskOf`), `ProducePlansService.harvest`.

## D4. Scope: fix Critical/High defects; record Medium/Low as outstanding — *confirmed*

See `bug-report.md` for what is fixed vs outstanding.

## D5. A plan's offers together promise at most its expected harvest

- An OPEN or DRAFT offer promises its whole quantity; a CLOSED offer promises only what was taken from it.
- Enforced on offer create, quantity change, reopen, and when the expected harvest is lowered, under a row lock on
  the plan. Plan offers can't be on sale before `harvestFrom`; a changed harvest window moves the dates of offers
  still on sale.
- Offers of FAILED or HARVESTED crops can't be reopened. At harvest the plan's drafts close and its posts on the market
  move into the harvest's lot (D20); accepted deals are filled from the lot like any order.
- **Assumption:** the expected quantity is the farmer's sellable estimate. A farmer wanting a safety margin offers
  less than expected (the app doesn't model yield ranges).

## D6. Unharvested produce is a commitment, not stock

Plans and their offers never create lots; accepted requests on a plan offer reserve quantity on the offer (`taken`)
and become orders the farmer fills once harvested. Market listings flag them `upcoming` with the crop status and
harvest window; `GET /offers?availability=now|upcoming` separates them.

## D7. An accepted request is a commitment that shrinks the demand

The feed post's `arranged` now counts AGREED and SUPPLIED supplies **and PENDING supplies created by accepting a
seller's request (or an off-market deal)**. A PENDING supply the buyer noted down by hand still leaves the quantity
open to the market. Effect: after accepting 120 of 200 kg, the post asks for 80 kg; sellers can't offer more.

## D8. Buyers view, but don't supply, other buyers' demands

The docs already said "BUYER (view only)"; the code let buyers request. Enforced in `canRequestOn`. Buyers reach other
buyers through the market instead (excess stock offers), which is how excess resale is modelled.

## D9. Everyone can request everyone's offers

The comments said only sellers' and suppliers' offers could be requested, but the code allowed buyer-posted offers
too. Kept as coded, because the business model needs buyers to sell excess stock to other buyers (S2 step 9);
comments fixed.

## D10. A supplier supplying part of a seller's order gets an order of its own

Previously only a piece appeared on the seller's order; the farmer had nothing to fill from its stock, so its inventory
never went down. Now accepting a supplier's request on an order post (or a seller's request on a supplier's offer for
an order) also creates a `SellerOrder` for the supplier, linked to the piece (`buyerPieceStatus`). The farmer assigns
stock and marks it delivered; its lot codes are written onto the seller's piece. The seller still confirms receipt on
its side (into stock or straight through).

## D11. Deliver only when fully sourced

An order (market or off-market) can be DELIVERED only when pieces + stock cover its quantity.

## D12. Demand changes after commitment

A demand can't be reduced below what sellers are committed to (accepted, agreed or supplied); raising it reopens
room for others. It can't be deleted while a seller has an open order for it: the buyer cancels that supply first.

## D13. Expiry is enforced at every point of sale

An offer past `availableUntil` can't be requested **or accepted** (a request sent while fresh can't be accepted
after expiry). Stock offers end at the lot's best-before at the latest and the end date can't be removed.

## D14. Concurrency: lock, re-read, then write

Business rules that check then write (capacity, status) lock the row they're about (`common/lock.ts`) in one global
order — plan → offer → request → demand/order — so concurrent users are serialized. A rare deadlock between unrelated
paths is rolled back by Postgres and returned as 409 "try again" (`common/concurrency.filter.ts`), never half-written.

## D15. Batch cost comes from the record the lot came from; unknown is reported, not zero

One helper (`stock/lot-cost.ts`) reads a lot's unit cost from its supply, market purchase, off-market purchase or
order piece. A lot with no price (e.g. own harvest) is flagged `costKnown: false` and counted in
`totals.unpricedLots`; order margins mark `costIncomplete`.

## D16. Wasting a lot wastes its unsold market stock too

"Move everything left to waste" now includes stock set aside for the lot's market posts but not sold: it's the same
physical (spoiled) batch. Pending requests on those posts are cancelled and the posts close. Stock already sold stays
sold — the poster settles with those buyers (replace, refund or deliver if still fine). A *partial* discard doesn't
touch market posts (the bruised part is assumed to be what's in hand).

## D17. Expired market stock is waste

A market post ends at its lot's best-before. Whatever hasn't sold by then is reported as wasted (and its cost as waste
cost), not as "on the market". It can still be taken back into the lot and formally wasted (it shows in the waste list
once wasted).

## D18. A deal on a market post made from a stock lot is already sourced

When a buyer (or seller) posts excess stock from a lot, the quantity is set aside from the lot (a MARKET release). An
order created by accepting a request on that post is therefore fully sourced: it can be delivered without assigning
stock again, its cost is that lot's purchase price, and the receiving buyer's lot notes the source lot's code.

## D19. Land listings become crop plans on acceptance

A supplier with empty land but no crop in mind lists the land (area, soil, water, crops it suits, when it's free) under
My produce and puts it on the market. Buyers, sellers and suppliers request a crop on it, for a demand, an order or
their stock, with the same checks as a request on an offer.

- Accepting a request creates, in one transaction, a `ProducePlan` on the land (`farmLandId`), a plan offer for the
  requested quantity shown only to the requester's role, and the request accepted on that offer
  (`OffersService.acceptIn`). The deal is then identical to one on a pre-harvest offer: D3 risk, D5 capacity, D6, D10.
- The expected harvest can't be below what was requested; the crop can't start (planting, or harvest if no planting
  day) before the land is free. Any headroom above the request can be sold through the normal plan offer flow.
- Land takes many requests (one field can grow several crops) and stays listed until the farmer closes it. Closing
  cancels pending requests; land that has been requested can't be deleted.
- **Assumption:** the farmer judges whether the land has room for another crop; the app doesn't model area per crop.
- **Code:** `apps/backend/src/farm-lands/farm-lands.service.ts`.

## D20. Stocks vs Produced: a post is stock once it's backed by stock

The Market's Stocks and Produced tabs follow what a post sells, not who posted it (`ProduceOfferDto.section`).
Buyers' and sellers' posts are always STOCK. A supplier's post is PRODUCED while it sells their own crop or produce
from My produce, and STOCK once it's backed by stock: posted from a lot, or listed from a stock purchase.

- At harvest, a crop's open posts keep selling from the new lot instead of closing. What's left of the harvest after
  the deals already made on the crop is set aside for them (a MARKET release, as when posting from My stocks), oldest
  post first. From then on they behave like any post from stock: D18 (deals are sourced), take back, waste (D16), and
  best-before once the lot is checked (D13/D17).
- A post that sold nothing yet moves as it is, keeping its pending requests. A post that already sold part of the
  crop closes at what it sold (those deals stay plan deals, with D3 risk) and a new stock post carries the rest, with
  the pending requests moved onto it. Posts the harvest leaves nothing for close, as before.
- Moved posts drop their plan link, so sales from stock never count toward the plan's capacity (D5) or risk (D3).
- Market insights count suppliers' stock-backed posts as stock, not produce.
- **Code:** `apps/backend/src/offers/market-section.ts`, `ProducePlansService.harvest`, `StockLotsService.moveOfferIntoLot`.
