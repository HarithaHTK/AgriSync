# Orders

Roadmap tasks: 2.7 and 3.2 (sourcing).

## Who and why

Anyone who has agreed to deliver something needs to see what is due, fill it from their stock, and say when it has gone
or won't.

## Flow

1. **Orders** → an order.
2. **Assign stock** → the lots the system picked → **Assign**.
3. Short of stock? A seller or supplier can **Add supplier** (name, quantity, pickup day) or **Ask the market**.
4. **Mark ready** if it helps, then **Mark delivered** → confirm. Or **Cancel order** → confirm.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Orders | `/orders` | Open ones first, next delivery on top: product, status or warning, who it's for, day and what's still to source | |
| Order | `/orders/:id` | Who, day, price, value, progress and what is still to source, lots used, suppliers' parts, notes | By state, below |
| Assign stock | `/orders/:id/assign` | Quantity (what's still to source), the lots that would be used | Assign |
| Add supplier | `/orders/:id/supplier` | Name, quantity, pickup day; phone, what you pay and notes under "More details" | Add supplier |

| Open order | Buttons |
|---|---|
| Something still to source | Assign stock, Mark ready (while in progress), Cancel order |
| Fully sourced | Mark delivered, Mark ready (while in progress), Cancel order |
| The buyer no longer wants it | Cancel order |

- Delivered and cancelled orders have no buttons.
- Cancel order sits below the details, away from the everyday buttons.
- An order sold from a crop that failed or came in short is marked, as is one the buyer cancelled.
- The lots come from the server's preview. Assigning sends those lots, so what is assigned is what was shown.
- With too little stock, the button assigns what there is and says so. A changed quantity shows the lots again first.
- **Get the rest** shows on an open order with something to source, to sellers and suppliers, unless the buyer no
  longer wants it. It holds Add supplier and Ask the market.
- The quantity starts at what is still to source, and the pickup day at the delivery day (today if that has passed).
- Ask the market asks who can see it, with only suppliers ticked. Once on the market, the order says who sees it.
- Requests from suppliers waiting on an order link to Requests received.
- If lots await their quality check, the form links to My stocks, leaving the form.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /orders` | |
| Preview | `POST /orders/{id}/stock/preview` | |
| Add supplier | `POST /orders/{id}/pieces` | The same as assigning |
| Ask the market | `POST /feed/orders` | The same as assigning |
| Assign | `POST /orders/{id}/stock` | Orders, lots, offers, crops, requests received, also after a failure |
| Ready, delivered, cancel | `PATCH /orders/{id}` | The same |

Missing from the API: nothing.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Delivering what isn't fully sourced, or a closed order (400) | The server's message, then the order as it now is |
| Stock changed since the preview (400 or 409) | The server's message, with the lots shown again |
| No usable stock | A sentence saying so, and how many lots await their check or are too old |
| More than is left to source (400) | The server's message on the supplier form, with the input kept |
| Already on the market (409) | The server's message, then the order as it now is |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given an order, when Assign stock is opened, then the lots that would be used show before anything changes.
- [x] Given too little stock, then only what there is can be assigned.
- [x] Given a fully sourced order, when marked delivered and confirmed, then it shows as delivered.
- [x] Given an order with something to source, then it can't be marked delivered.
- [x] Given an order, when cancelled, then the confirmation says what is undone first.
- [x] Given a failed or short crop, then the order says it is at risk.

- [x] Given an order with something to source, when a supplier is added, then their part is listed and less is left.
- [x] Given an order with something to source, when the market is asked, then it says who can see it.

## Not included

- Taking assigned stock back, choosing lots by hand, editing notes (web portal).
- Editing, confirming or removing a supplier's part, changing who sees the order or taking it off the market (web
  portal). Receiving a supplier's part (3.3).
- Off-market orders: adding one.
