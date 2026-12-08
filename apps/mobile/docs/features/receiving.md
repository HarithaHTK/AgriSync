# Receiving

Roadmap tasks: 3.3 (sellers and suppliers) and 4.3 (buyers, at the end).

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

- Buyers have their own Incoming tab; see below.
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

- Changing or cancelling what is on its way (web portal).

## Buyers

A buyer needs to record at the door that a supply arrived, and check its quality there and then.

### Flow

1. **My stocks** → **Incoming** → the supply. Or a demand → **Receive from …**.
2. Check the day it arrived → **Receive**.
3. The new lot's quality check opens. Skipped, the lot waits in **In stock**.

### Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| My stocks, Incoming tab | `/stocks` | Product, quantity and supplier, expected day, status; soonest first | |
| Receive | `/incoming/:id` | The same, the price you pay and notes; the day it arrived | Receive |

- The day it arrived starts at today and can't be later.
- A supply with no price asks for the price you pay.
- The whole quantity is received. A different amount is changed on the web portal first.
- Empty: "Nothing on its way. Supplies for your demands show here."

### API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List | `GET /stock/incoming` | |
| Receive | `PATCH /supplies/{id}/status` with `SUPPLIED` | Incoming, lots, demands, offers and requests received, also after a failure |
| Find the new lot | `GET /stock/lots`, the one with this `supplyId` | |

Missing from the API: nothing.

### What can go wrong

| Situation | What the user sees |
|---|---|
| The server won't take it (400), such as a future day | The server's message, with the input kept |
| Received, but the lots can't be loaded | "Received. Check it in My stocks." |
| Opened after it was received | "This delivery isn't waiting to be received." |

### Acceptance criteria

- [x] Given a supply on its way, when marked as received, then it becomes a lot and its quality check opens.
- [x] Given a demand with a supply to come, then it can be received from there.
- [x] Given a supply with no price, then the price is asked for.

### Not included

- Receiving a different quantity, cancelling or undoing a supply (web portal).
