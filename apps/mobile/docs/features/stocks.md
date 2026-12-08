# My stocks

Roadmap task: 2.6.

## Who and why

Anyone holding produce needs to see what they have, record a quality check, put some on sale and throw away what has
gone bad.

## Flow

1. **My stocks** → a lot, or type its code → **Inspect** → quality and best-before → **Save check**.
2. A lot → **Sell** → quantity, price, who sees it → **Add to market**.
3. A lot → **Discard** → part or all, and why → confirm.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| My stocks | `/stocks` | A code field; lots with stock left: product, state, quantity and code, best-before | |
| Lot | `/stocks/:id` | What's left, state, delivery and quality details, notes, history | By state, below |
| Inspect | `/stocks/:id/inspect` | Quality, best-before; under More details, the rest | Save check |
| Sell | `/stocks/:id/sell` | Quantity (all that's left), price, notes, who sees it | Add to market |
| Discard | `/stocks/:id/discard` | Part or all, how much, why | Discard |

| Lot is | Buttons |
|---|---|
| Awaiting inspection | Inspect, Discard |
| Inspected | Sell, Discard, and "Change quality check" under the details |
| Past best-before | Discard, and "Change quality check" |
| Used up | None. Discard stays while some is still unsold on the market |

- The state comes from the server. The list keeps the server's order, soonest best-before first.
- A code is looked up by the server, so it works for used up lots too. Capitals and spaces don't matter.
- "All of it" also throws away what's on the market and unsold, and cancels requests for it. The confirmation says so.
  It's preselected for a lot past its best-before.
- Saving a check sends only the optional details that changed.
- A harvested crop links to its lot.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /stock/lots`, with `view=HISTORY` for a used up lot | |
| Find by code | `GET /stock/lots/by-code/{code}` | Lots |
| Inspect | `PATCH /stock/lots/{id}/inspection` | Lots and offers, also after a failure |
| Sell | `POST /stock/lots/{id}/market` | The same |
| Discard part | `POST /stock/lots/{id}/discard` | The same |
| Discard all | `POST /stock/lots/{id}/waste` | The same |

Missing from the API: nothing. A lot can't be fetched by id, so it is found in the lists.

## What can go wrong

| Situation | What the user sees |
|---|---|
| No lot with that code | "No stock lot with that code." |
| More than is left, or a wrong day (400) | The server's message, with the input kept |
| The lot changed meanwhile (409) | The server's message, with the lot reloaded |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given a lot's code, when typed, then the lot opens.
- [x] Given an uninspected lot, then it can't be sold.
- [x] Given quality and best-before, when saved, then the lot can be sold.
- [x] Given part of a lot, when discarded and confirmed, then that much is gone.
- [x] Given a lot past best-before, then it can only be discarded or rechecked.

## Not included

- Scanning a lot's label (later).
- Past lots as a list, waste records, taking stock back from the market (web portal).
- Assigning lots to an order (2.7).
