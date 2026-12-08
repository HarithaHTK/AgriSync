# Orders

Roadmap task: 2.7.

## Who and why

Anyone who has agreed to deliver something needs to see what is due, fill it from their stock, and say when it has gone
or won't.

## Flow

1. **Orders** → an order.
2. **Assign stock** → the lots the system picked → **Assign**.
3. **Mark ready** if it helps, then **Mark delivered** → confirm. Or **Cancel order** → confirm.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Orders | `/orders` | Open ones first, next delivery on top: product, status or warning, who it's for, day and what's still to source | |
| Order | `/orders/:id` | Who, day, price, value, sourced and still to source, lots used, suppliers' parts, notes | By state, below |
| Assign stock | `/orders/:id/assign` | Quantity (what's still to source), the lots that would be used | Assign |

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
- Requests from suppliers waiting on an order link to Requests received.
- If lots await their quality check, the form links to My stocks, leaving the form.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /orders` | |
| Preview | `POST /orders/{id}/stock/preview` | |
| Assign | `POST /orders/{id}/stock` | Orders, lots, offers, crops, requests received, also after a failure |
| Ready, delivered, cancel | `PATCH /orders/{id}` | The same |

Missing from the API: nothing.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Delivering what isn't fully sourced, or a closed order (400) | The server's message, then the order as it now is |
| Stock changed since the preview (400 or 409) | The server's message, with the lots shown again |
| No usable stock | A sentence saying so, and how many lots await their check or are too old |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given an order, when Assign stock is opened, then the lots that would be used show before anything changes.
- [x] Given too little stock, then only what there is can be assigned.
- [x] Given a fully sourced order, when marked delivered and confirmed, then it shows as delivered.
- [x] Given an order with something to source, then it can't be marked delivered.
- [x] Given an order, when cancelled, then the confirmation says what is undone first.
- [x] Given a failed or short crop, then the order says it is at risk.

## Not included

- Taking assigned stock back, choosing lots by hand, editing notes (web portal).
- Adding suppliers' parts and asking the market (3.x), off-market orders.
