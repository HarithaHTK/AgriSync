# Receiving

Roadmap task: 3.3.

## Who and why

A seller or supplier needs to see what is still to come, and record it when it arrives: bought stock, a supplier's part of
an order, or their own harvest.

## Flow

1. **My stocks** → **Incoming** → the delivery. Or an order → **Receive from …**.
2. For an order's supply, choose **Into my stock** or **Straight to the buyer**. Check how much arrived → **Receive**.
3. Into stock, the new lot's quality check opens. Skipped, it waits in **In stock**. A lot wholly set aside for an order
   isn't listed there, so this is the moment to check it.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| My stocks, Incoming tab | `/stocks` | Product, quantity and supplier, day and what it's for, status; soonest first | |
| Receive | `/incoming/:id` | The same and the price you pay; where it goes; how much arrived | Receive |

- Buyers have no Incoming tab. They receive on their demands (4.4).
- A supplier's own crop is listed too, and opens the crop on My produce, where its harvest is recorded.
- "How much arrived" starts at the full amount, and is sent only if changed.
- A supply on a stock demand with no price asks for the price you pay.
- Empty: "Nothing on its way. What you buy for stock and what suppliers owe your orders shows here."

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List | `GET /stock/seller/incoming` | |
| Receive | `POST /stock/seller/receive` | Incoming, lots, orders, offers and requests received, also after a failure |

Missing from the API: nothing.

## What can go wrong

| Situation | What the user sees |
|---|---|
| More than was ordered, or the order can't change (400) | The server's message, with the input kept |
| Already received or cancelled (409) | The server's message, with the input kept |
| Opened after it was received | "This delivery isn't waiting to be received." |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given supply on its way, then it is listed with who it's from and what it's for.
- [x] Given a delivery, when received into stock, then it becomes a lot and its quality check opens.
- [x] Given less arrived than was ordered, then that much is received.
- [x] Given a supplier's part of an order, when sent straight to the buyer, then no lot is made.

## Not included

- Receiving a buyer's deliveries (4.4).
- Changing or cancelling what is on its way (web portal).
