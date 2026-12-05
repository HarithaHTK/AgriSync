# Workflow analysis

How AgriSync's workflows worked on `main` (commit `293dc86`), how a real agricultural supply chain works, and where the
two differed. Established by reading every backend module and by running the scenarios in `qa-scenarios.md` against
the running app as demo users.

## Stakeholders as implemented

| Role | Portal | Can publish | Can buy |
|---|---|---|---|
| Buyer (hotel, supermarket, restaurant) | `/dashboard` | Demands (to the feed); excess stock from a lot (market offer) | Offers of anyone, against one of its demands |
| Seller (wholesaler) | `/seller` | Offers (from stock or purchases); its orders' unsourced part (order post) | Offers of anyone, for an order, a stock demand or its own stock; off-market trades |
| Supplier (farmer) | `/supplier` | Produce plans (future harvests) and offers from them; offers of stock | Offers of anyone; can supply sellers' order posts |

## Core workflows (as implemented)

1. **Demand → feed → supply request → order.** A buyer creates a demand (daily/weekly/monthly, all at once or in
   portions) and publishes it to the feed for sellers and/or suppliers. A seller sends a supply request (quantity,
   price, day). Accepting it creates a PENDING supply in the buyer's records and a `SellerOrder` for the seller.
2. **Filling an order.** The seller assigns stock from its lots (an allocation) and/or adds pieces from suppliers:
   entered by hand, from accepted requests on its order post, from offers it requested, or from off-market trades.
   Pieces can be received into stock (as a lot) or passed straight through. Delivering marks the buyer's supply
   SUPPLIED, which creates a stock lot for the buyer whose notes carry the seller's lot codes.
3. **Offers (the market).** Anyone posts produce (quantity, price, availability window, audience). Requests against
   an offer are accepted by the poster; accepting creates the same deal as in (1), or a piece on the requester's order,
   or a stock purchase.
4. **Stock lots.** Every delivery/purchase/harvest becomes a lot with a printable code, inspected for quality and
   best-before before it can be released. Releases are USED (allocation/order), DISCARDED (waste) or MARKET (set aside
   for an offer; can be taken back).
5. **Produce plans.** A supplier records a crop (product, expected quantity, planting day, harvest window) and moves
   it PLANNED → PLANTED → GROWING → HARVESTED (becomes a lot) or FAILED. A plan can go on the market before harvest as
   an offer linked to it.

## Expected real-world workflows

- **Forward contracting on future harvests.** Buyers and wholesalers commit to a farmer's crop weeks ahead. The
  farmer can only promise what the field will yield; delays move the delivery date; a short or failed harvest is a
  known risk that both sides must be told about so they can re-source. Unharvested produce is a commitment, never
  stock.
- **Consolidation.** A wholesaler fills one buyer order from its own stock plus several farmers, each farmer drawing
  down its own inventory; every batch stays traceable from field to kitchen.
- **Perishables are released first-expiry-first-out (FEFO)**, not by batch size, and expired stock is never sold.
- **Commitments are exclusive.** Once a buyer accepts a seller for 120 of 200 kg, the market should only ask others
  for the remaining 80 kg; two people can't be given the same stock.
- **Cancellation unwinds.** If a seller backs out, the buyer's need is open again and the upstream farmers are released.
- **Excess resale.** A hotel overstocked on tomatoes sells them to another buyer before best-before.
- **Waste is accounted, never hidden.** Spoiled or expired stock is written off with a reason and cost, can't be used
  or sold, and a spoiled batch comes off the market entirely (what was already sold is settled with those buyers).
- **Demands close the loop.** A demand is done only when what was needed has actually been delivered (in full, in
  portions, from several sources, or topped up after a short delivery), not when it was agreed.

## Differences found (main) and status

| # | Gap | Found by | Status |
|---|---|---|---|
| 1 | One harvest could be sold several times (each plan offer checked alone; quantity editable above plan; MAX not SUM when lowering the plan) | S1.2–S1.4 | Fixed (BUG-001) |
| 2 | Delayed harvest didn't move offer dates; offers could be on sale before the harvest | S1.5, S1.10 | Fixed (BUG-002) |
| 3 | Harvest shortfall / crop failure silently left deals in place; no signal to the other side | S1.7, S1.9 | Fixed (BUG-003) |
| 4 | Harvested crop stayed on sale through its plan offer *and* as a lot (double selling) | S1.8 | Fixed (BUG-004) |
| 5 | Market couldn't tell pre-harvest offers from stock on hand; no "upcoming" view | S1.1 | Fixed (BUG-005) |
| 6 | Double-clicked accept created duplicate supplies/orders | S6.1 | Fixed (BUG-006) |
| 7 | Expired produce (or past a lot's best-before) could still be sold; stock offers could be extended past best-before | S5.1–S5.3 | Fixed (BUG-007, BUG-008) |
| 8 | Accepted commitments didn't reduce what a demand still needed | S2 step 2, S3.1 | Fixed (BUG-009) |
| 9 | Concurrent accepts/pieces/status changes could overcommit or contradict | S6.3, S6.5, S6.6 | Fixed (BUG-010) |
| 10 | Seller cancelling an order left the buyer's demand covered and farmers committed | S3.4 | Fixed (BUG-011) |
| 11 | Order could be delivered with nothing sourced | S3.5 | Fixed (BUG-012) |
| 12 | Demand could be cut below / deleted under accepted commitments | S3.3, S3.6 | Fixed (BUG-013) |
| 13 | Buyers could supply other buyers' demands (docs: view only) | S3.2 | Fixed (BUG-014) |
| 14 | Batch release was smallest-batch-first, not FEFO | S4.2 | Fixed (BUG-015, business decision) |
| 15 | A farmer supplying part of a seller's order had no order of its own → its stock never went down | S2 traceability, S7.3 | Fixed (BUG-016) |
| 16 | Batch cost read two different ways; unknown cost silently valued at 0 | audit, S4.6 | Fixed (BUG-017) |
| 17 | Expired market stock reported as "on the market", not waste | S8.4 | Fixed (BUG-018) |
| 18 | Wasting a spoiled lot left part of it on sale | S8.6 | Fixed (BUG-019) |
| 19 | A buyer's excess-stock sale couldn't be delivered, so the receiving buyer's demand stayed unfulfilled; its margin ignored cost | S2 step 9, S9 M1 | Fixed (BUG-020) |

## Missing business capabilities (not built in this pass)

- **Partial-harvest delivery workflow**: when a harvest is short, the app flags affected deals but doesn't propose a
  pro-rata allocation or partial delivery; people resolve it (decision D3).
- **Notifications**: at-risk, cancellations and reopened demands are visible in lists but nothing pushes them.
- **Payments / invoicing**: money is quantity × agreed price; there is no payment, credit or settlement record.
- **Automatic expiry**: expiry is enforced when acting (send/accept/release), not by a job that closes listings.
- **Planned yield ranges**: plans carry one expected quantity; a min/max yield or confidence would let farmers sell
  safely below the expected figure.
- **Quality grades on offers**: offers don't carry the lot's quality grade.
