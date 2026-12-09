# My offers

Roadmap task: 2.4.

## Who and why

A supplier needs to sell a crop before it's harvested. Anyone with produce on sale needs to see it, change the terms and
take it off the market.

## Flow

1. **My produce** → a crop → **Sell before harvest** → quantity, price, who sees it → **Add to market**.
2. **My stocks** → **On market** → an offer → **Edit offer** or **Close offer**.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Sell before harvest | `/produce/:id/sell` | The crop, quantity, price, notes, who can see it | Add to market |
| My stocks, On market tab | `/stocks?tab=market` (`/offers` opens it) | Product, status, what's left and the price, requests waiting or the days | |
| Offer | `/offers/:id` | Price, quantities, days, harvest, lot, location, who sees it, notes | By status, below |
| Edit offer | `/offers/:id/edit` | Quantity, price, days, location, notes | Save changes |

| Offer is | Buttons |
|---|---|
| Not on market | Add to market (asks who sees it), Edit offer |
| On the market | Edit offer, Close offer |
| Closed | Reopen offer, Edit offer |

- A pre-harvest offer takes its product, unit, location and days from the crop.
- The quantity starts as the expected harvest only if the crop has no offers. Otherwise it's left empty, because only the
  server works out what is left to offer.
- Everyone is ticked to start with, as when the API isn't told.
- Closing is confirmed first, saying how many requests are cancelled and what stays sold.
- An offer that can't go back on the market says why: its crop is over, its last day passed, or nothing is left.
- Editing sends only what changed. Stock set aside from a lot keeps its quantity.
- The list is fetched again each time the screen is opened.
- Requests waiting on an offer are listed under it and open on [Requests received](requests-received.md).

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /offers/mine` | |
| Sell before harvest | `POST /offers` with `producePlanId`, then `PATCH /offers/{id}` to open it | Offers and crops, also after a failure |
| Edit, add, close, reopen | `PATCH /offers/{id}` | Offers and crops, also after a failure |

Missing from the API: nothing. An offer can't be fetched by id, so it is found in the list.

## What can go wrong

| Situation | What the user sees |
|---|---|
| More than the crop can promise (400) | The server's message, which says how much is left, with the input kept |
| Saved but couldn't go on the market | "Saved, but not on the market yet" and the reason, then the offer, to add from there |
| A change that requests no longer allow (400) | The server's message, then the offer as it now is |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given a crop still growing, when sold, then an offer with the crop's days is on the market.
- [x] Given a harvested or failed crop, then it can't be sold from the crop.
- [x] Given an offer on the market, when closed and confirmed, then it shows as closed.
- [x] Given a changed price, then only the price is sent.
- [x] Given publishing failed after saving, then no second offer is made.

## Not included

- Offering stock you have: that is done from a lot, in [My stocks](stocks.md).
- Deleting an offer, removing it from the market, taking stock back to its lot, changing its product, unit or who
  already sees it (web portal).
