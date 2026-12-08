# Demands

Roadmap task: 4.1.

## Who and why

A buyer needs to say what they need, let others offer to supply it, and see how much of it is arranged.

## Flow

1. **Demands** → **New demand** → product, how much, when → **Add demand**.
2. On the demand, **Add to market** → who sees it → **Add to market**.
3. Requests come in; accept them from the demand or from Requests received. The demand shows how much is arranged.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Demands | `/demands` | Product, status, how much and when, how much is arranged | New demand |
| New demand | `/demands/new` | Product, quantity, day, week or month, date; notes under "More details" | Add demand |
| Demand | `/demands/:id` | Progress, delivered so far, requests awaiting you, who is supplying (with **Receive from …** for what is still to come), portions, who sees it, notes | Add to market |

- Demands still being filled come first, soonest first; fulfilled and past ones follow.
- The product is one of the buyer's own. Products are managed on the web portal, so with none the form says so.
- The unit is the product's. The quantity is wanted all at once; portions made on the portal are shown.
- Sellers and other buyers start ticked, as the server does when no choice is made.
- **Add to market** is hidden once the demand is fulfilled or already posted.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /demands`, `GET /feed/mine`, `GET /supplies?demandId=` | |
| Choose a product | `GET /products` | |
| Add | `POST /demands` | Demands, posts, supplies, also after a failure |
| Add to market | `POST /feed` | The same |

Missing from the API: nothing.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Already arranged in full, or already on the market (400, 409) | The server's message, then the demand as it now is |
| Posts or supplies can't be loaded | A retry in that part; the rest of the demand still shows |
| No connection | "Can't reach the server…", with the input kept |

## Acceptance criteria

- [x] Given a product, when a demand is added, then it opens, ready to go on the market.
- [x] Given a demand, when added to the market, then it says who can see it.
- [x] Given accepted requests, then the demand shows how much is arranged and who is supplying.
- [x] Given no products, then the app says where to add them.

## Not included

- Editing or deleting a demand, changing who sees it or removing it from the market (web portal).
- Demands in portions (later). Receiving a supply is described in `receiving.md`.
