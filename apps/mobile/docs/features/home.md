# Home

Roadmap tasks: 2.8, B8 and 2.8a.

## Who and why

Someone opening the app between jobs needs to see what is waiting for them, and get to it in one tap.

## Flow

1. Open the app, or tap **Home**.
2. Tap a row to act on it.

## Screens

| Section, in this order | What is in it | A row opens | When there are more |
|---|---|---|---|
| Weather warnings | Floods and heavy rain at your saved locations | Nothing | First 3 |
| Orders at risk | Open orders with a failed or short crop, or no longer wanted | The order | All shown |
| Purchases at risk | Your requests to buy from a crop that failed or came in short | The request | All my requests |
| Requests to answer | Requests received and awaiting review | The request | All requests received |
| Orders to deliver | The other open orders, next delivery first | The order | All orders |
| Harvests coming up | Suppliers: crops due within 14 days, or overdue | The crop | All crops |
| Stock to look at | Lots awaiting inspection, to use soon, or past best-before | The lot | All stock |
| Needed on the market | Sellers and suppliers: products the market is short of | Market, searched for that product | All needs |

- A section with nothing in it isn't shown. With nothing at all: "Nothing needs you right now."
- Loaded again on tapping the Home tab, on coming back from a row, and by pulling down.
- If loading again fails, the rows stay, under the reason. It never says there is nothing to do.
- Locations are added on the web portal until task 5.3, so most people won't see weather warnings before then.

## Summary endpoint (B8)

`GET /home` returns what Home shows in one call. Each section has `items`, the first 3 in the shapes the full lists use,
and `total`. Orders at risk are never cut.

| Section | What is in it |
|---|---|
| `alerts` | Floods in the next 7 days and 50 mm or more of rain in a day in the next 3, at saved locations |
| `ordersAtRisk`, `ordersDue` | Open orders, next delivery first |
| `dealsAtRisk` | Purchases from a failed or short crop, until they arrive or are called off |
| `requestsToAnswer` | Both kinds of request, newest first |
| `harvests` | Suppliers: crops due within 14 days, or overdue |
| `lotsToCheck` | Stock awaiting inspection, to use soon, or past best-before |
| `needs` | Sellers and suppliers: products others need that the market is short of, soonest first |

Forecasts come from Google. Home waits 2.5 seconds for them at most, then loads without warnings.

## Acceptance criteria

- [x] Given requests, orders, risks and stock needing attention, then each shows under its heading.
- [x] Given a row, when tapped, then the thing to act on opens, and back returns to Home.
- [x] Given nothing to do, then Home says so.
- [x] Given it couldn't be loaded, then Home says so instead of "nothing".
- [x] Given a warning, a harvest or a shortage, then each shows under its heading.

## Not included

- Deliveries to receive, for buyers and sellers (3.x and 4.x).
- Notifications (B2).
