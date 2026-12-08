# Home

Roadmap task: 2.8.

## Who and why

Someone opening the app between jobs needs to see what is waiting for them, and get to it in one tap.

## Flow

1. Open the app, or tap **Home**.
2. Tap a row to act on it.

## Screens

| Section, in this order | What is in it | A row opens | When more than 3 |
|---|---|---|---|
| Orders at risk | Open orders with a failed or short crop, or no longer wanted | The order | All shown |
| Purchases at risk | Your requests to buy from a crop that failed or came in short | The request | All my requests |
| Requests to answer | Requests received and awaiting review | The request | All requests received |
| Orders to deliver | The other open orders, next delivery first | The order | All orders |
| Stock to look at | Lots awaiting inspection, to use soon, or past best-before | The lot | All stock |

- A section with nothing in it isn't shown. With nothing at all: "Nothing needs you right now."
- The same for every role.
- Loaded again on tapping the Home tab, and by pulling down.
- If part can't be loaded, the rest shows under the reason with **Try again**. It never says there is nothing to do.

## API

| Shows | Endpoint |
|---|---|
| Orders | `GET /orders` |
| Requests to answer | `GET /supply-requests`, `GET /offer-requests` |
| Purchases at risk | `GET /offer-requests/mine` |
| Stock | `GET /stock/lots` |

## Proposed: a summary endpoint (B8)

Home makes five calls, and each returns a whole list with its history to show a few rows. That is slow on a weak signal
and grows with use. `GET /home` would return only what Home shows:

- `ordersAtRisk`, `ordersDue`, `dealsAtRisk`, `requestsToAnswer`, `lotsToCheck`
- each with up to 3 items in the shapes the lists use, and the total count

It would also let the server decide when something stops needing attention. Today a purchase keeps its `planRisk` after
its order is delivered, because `GET /offer-requests/mine` doesn't say that the deal is finished, so the row stays on
Home.

Not built: it needs the owner's go-ahead.

## Acceptance criteria

- [x] Given requests, orders, risks and stock needing attention, then each shows under its heading.
- [x] Given a row, when tapped, then the thing to act on opens, and back returns to Home.
- [x] Given nothing to do, then Home says so.
- [x] Given part failed to load, then Home says so instead of "nothing".

## Not included

- Deliveries to receive, for buyers and sellers (3.x and 4.x).
- Notifications (B2).
