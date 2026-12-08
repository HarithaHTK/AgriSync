# Market

Roadmap tasks: 2.1 (Needs) and 3.1 (Produce). The market has a tab for each, and one search for both.

## Needs

### Who and why

A supplier or seller needs to see what others are short of, and offer to supply part of it, while away from a desk.
Buyers see other buyers' demands, view only.

### Flow

1. Open **Market**, and search by product if the list is long.
2. Open a need.
3. **Request to supply**: quantity and day are filled in, enter a price, **Send request**.

### Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Market | `/market` | Open posts: product, still needed, who and when. A chip if your request is awaiting review | |
| Need | `/market/:id` | Still needed, progress, when, who posted, notes, portions, your pending requests | Request to supply |
| Request | `/market/:id/request` | Portion (if the demand has portions), quantity, price, delivery day, notes under "More details" | Send request |

- The day starts on the portion's day, else the post's due day, else the start of the period. A day already past starts
  as today. Any day can be chosen: the person who receives the request decides.
- No total is shown: the API doesn't give one before the request is sent.
- Empty: "Nothing needs supply right now. New needs appear here."
- A buyer sees "Buyer accounts can look, but can't offer to supply." instead of the button.
- With a request already pending (and no portion left to ask for), the button gives way to "To change your request,
  withdraw it in My requests first."

### API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /feed?status=OPEN` | |
| Which posts you've asked about | `GET /supply-requests/mine` | |
| Send a request | `POST /supply-requests` | Both of the above, also after a failure |

Missing from the API: nothing. There is no `GET /feed/{id}`, so a need is found in the open list.

### What can go wrong

| Situation | What the user sees |
|---|---|
| More than is still needed, or the post closed (400) | The server's message at the top of the form |
| A request is already pending (409) | The server's message at the top of the form |
| The post closed before it was opened | "This is no longer on the market." and a way back |
| No connection | "Can't reach the server…"; what was typed stays |
| Your requests can't be loaded | The needs still show, without chips. The server still refuses a duplicate |

### Acceptance criteria

- [x] Given open posts, when Market is opened, then each shows its product, what's still needed, who and when.
- [x] Given a typed product name, then only matching posts show.
- [x] Given a supplier or seller, when a request is sent, then "Request sent" shows and the need is marked as awaiting
      review.
- [x] Given a demand in portions, then the request names the chosen portion.
- [x] Given a buyer, then there is no way to send a request.

### Not included

- Withdrawing a request (2.2), closed posts and a post's history (web portal).

## Produce

### Who and why

A seller or supplier needs to buy from others, to fill one of their orders or to have in stock. A buyer needs to buy
for one of their demands (task 4.2).

### Flow

1. **Market** → **Produce** → an offer.
2. **Request produce**: what it's for, quantity and day are filled in, **Send request**.
3. A buyer with no demand to put it on is sent to **New demand**.

### Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Produce | `/market` | Open offers: product, how much at what price, who has it and when | |
| Offer | `/market/produce/:id` | Available days, harvest, who sells it, location, notes, your pending requests | Request produce |
| Request | `/market/produce/:id/request` | What it's for, quantity, delivery day, message under "More details" | Send request |

- A buyer is asked "Which demand is it for?": their demands in the offer's unit whose days haven't passed and that
  still lack supply, one line for each portion. The same product comes first and is chosen; otherwise none is chosen.
- A seller or supplier: "What's it for?" lists your open orders in the offer's unit that still need supply, then **My own stock**. It starts
  on an order for the same product, or else on your own stock.
- The quantity starts at what the order or demand still lacks (`unassigned`, `notArranged`), up to what's offered; for
  your own stock, at all that's offered.
- The day starts on the order's delivery day or the demand's first day (a portion's due day), else the first day
  offered, never before the offer starts or in the past.
- The price is the offer's, so it isn't asked.
- Offers whose last day has passed aren't listed.
- Each order, demand or portion, and your own stock, can have one request awaiting review.

### API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /offers?status=OPEN` | |
| Which offers you've asked about | `GET /offer-requests/mine` | |
| Orders or demands to choose from | `GET /orders` or `GET /demands`, each time the form opens | |
| Send a request | `POST /offer-requests` | All of the above, also after a failure |

Missing from the API: nothing. `notArranged` was added to demands and their portions for this.

### What can go wrong

| Situation | What the user sees |
|---|---|
| More than is available or than the order or demand lacks, or the offer closed (400) | The server's message at the top of the form |
| A request is already pending (409) | The server's message at the top of the form |
| Your orders or demands can't be loaded | An error with a retry, so one isn't missed |
| A buyer has no demand in the offer's unit that lacks supply | Says so, with **New demand** |

### Acceptance criteria

- [x] Given stock and crops on sale, then each shows what's left, the price, who has it and when.
- [x] Given an order for the same product, when a request is sent, then it names that order.
- [x] Given "My own stock", then the request names no order.
- [x] Given a buyer with a demand for the same product, when a request is sent, then it names that demand.
- [x] Given a demand in portions, then the request names the chosen portion.
- [x] Given a buyer with nothing to put it on, then the app offers to add a demand.

### Not included

- A seller's request for a stock demand, receiving what was bought (3.3, and 4.3 for buyers).
