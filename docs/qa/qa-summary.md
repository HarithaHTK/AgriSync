# QA summary

Branch `qa-and-bug-fixes`, from `main` at `293dc86`.

## Result

| | |
|---|---|
| Scenarios executed against the live app | 9 suites, 66 checks |
| Before (main), first 47 checks | 20 pass, **27 fail** |
| After (branch) | **66 pass**, 0 fail |
| Unit tests | 11 pass (FEFO allocation, plan capacity/risk) |
| Issues found | 20 fixed (2 Critical, 15 High, 3 Medium) + 14 outstanding (Medium/Low/design/data) |
| Market state after the run | Every demo buyer demand supplied (196 FULFILLED, 7 OVER from pre-fix bugs), no open demand post or order |
| Builds | backend `tsc`/`nest build` and portal `next build` succeed; `docs/openapi.yaml` regenerated |
| Demo users | 9 created (3 per role) of the 15 allowed |

## What was wrong, in business terms

1. **Future harvests could be oversold** — the same 500 kg crop could be offered (and bought) several times, harvest
   delays didn't reach buyers, short or failed harvests were invisible to the people who'd bought them, and harvested
   produce stayed on sale twice. The market couldn't show what's coming at all.
2. **Commitments weren't exclusive** — accepted deals didn't reduce what a demand still needed, and simultaneous clicks
   created duplicate supplies/orders or let two sellers fill the same need.
3. **Expired produce could be sold** through requests made while it was fresh.
4. **Cancellations didn't unwind**, and orders could be delivered with nothing sourced.
5. **Inventory drifted** — farmers supplying part of a wholesaler's order never had their stock drawn down, and batches
   were released smallest-first instead of first-expiry-first.
6. **Waste leaked** — wasting a mouldy lot left part of it on sale, and stock that expired on a market post was reported
   as still for sale instead of wasted.
7. **Demands could get stuck** — a buyer's excess-stock sale couldn't be delivered under the new sourcing rule, so the
   receiving buyer's demand could never be fulfilled (found by fulfilling every open demand end to end).

All five are fixed and covered by scenarios. See `bug-report.md` for each issue and `business-rule-decisions.md` for
the rules chosen (D1–D4 confirmed by the product owner).

## Future produce planning: now supported end to end

- A farmer publishes expected harvests (quantity, harvest window, crop status) and sells them before planting, up to
  the expected quantity in total.
- Buyers and sellers find upcoming supply (`Upcoming harvest` filter, pre-harvest tags; API `availability=upcoming`) and
  commit to it; commitments reserve the offer, never create stock.
- Delays move the offer dates; at harvest the lot replaces the offer and accepted deals are filled from it with
  lot-level traceability down to the buyer.
- Failure or shortfall is confirmed by the farmer and flagged to everyone affected; people decide the resolution.

## Coverage

- **Automated:** every fixed bug has a regression scenario (end-to-end, against the real API and database) and the pure
  rules have unit tests. Suites: future planning, interconnected chain, demand/orders, inventory, freshness,
  concurrency, cross-role, waste, and demand fulfilment (incl. a market-clearing run that fulfils every open demand).
- **Not automated:** portal interactions (no browser tool was available; server-rendered pages were checked instead —
  see `qa-scenarios.md` UI checks), CSV import/export, prices/consumption modules, admin, auth edge cases.
- The e2e suite needs the app running and writes test data into the dev database (unique product names per run).

## Remaining risks

- **Outstanding issues** (`bug-report.md`, OUT-01…OUT-12): no expiry job, read-then-create duplicate checks, unguarded
  request re-targeting, missing server-side date rules, uninspected cross-dock lots, linked-supply drift, float money.
  None lets stock be oversold after this pass, but they leave inconsistent records in edge cases.
- **Shortfall resolution is manual** by design; with many buyers on one crop, a guided allocation would help.
- **No notifications:** at-risk deals and reopened demands are visible only when the user opens the page.
- **No payments/settlement:** profitability is computed from agreed prices, not money actually exchanged.
- **Portal UI not exercised in a real browser** in this pass.

## Readiness

**Suitable for a supervised pilot** with real buyers, wholesalers and farmers: the core flows — demand → order →
delivery, consolidation from several sources, excess resale, and selling future harvests — now keep inventory and
commitments consistent, including under concurrent use. Before wider production use: run the portal flows in a browser,
close OUT-01/02/05/07, and add notifications for at-risk and cancelled deals.

## Commits on the branch

1. `test(backend)`: end-to-end scenario suites (baseline 20/47).
2. `fix(backend)`: future-harvest selling and offer accepts.
3. `fix(backend)`: demand, order and stock integrity.
4. `fix(backend)`: one batch-cost rule, at-risk supplier orders, unit tests.
5. `feat(portal)`: upcoming supply on the market, at-risk tags, shortfall confirmation.
6. `docs(qa)`: this record.
7. `fix`: waste and demand fulfilment (BUG-018–020) with scenarios S8 and S9.
