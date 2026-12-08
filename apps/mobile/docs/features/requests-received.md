# Requests received

Roadmap task: 2.5.

## Who and why

Anyone with a demand, an order or produce on sale needs to see who is asking and answer them.

## Flow

1. **More** → **Requests received**, or an offer → a request waiting on it.
2. Open a request.
3. **Accept request** → confirm, or **Reject request** → say why if you like.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Requests received | `/received` | Both kinds, those waiting first, then newest: product, who offers or wants how much, delivery day, status | |
| Request | `/received/:id` | The same, portion, when it came, their message, your reason if rejected | Accept request, Reject request, while awaiting review |

- Accepting is confirmed first, saying what it will do: add to your supplies, add them to your order, or make an order
  for you.
- A request the server flags as more than there is says so, but can still be answered. The server decides.
- A crop failed or short is shown as on My requests.
- Empty: "No requests yet. When someone sends you one, it appears here."

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /supply-requests`, `GET /offer-requests` | |
| Accept | `POST /supply-requests/{id}/accept` or `POST /offer-requests/{id}/accept` | Both lists, offers and crops, also after a failure |
| Reject | `POST …/{id}/reject` with an optional reason | The same |

Missing from the API: nothing. Neither kind can be fetched by id, so a request is found in the lists.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Already handled or withdrawn (400) | The server's message, then the new status, with no buttons |
| More than a demand still needs (409) | The server's message, to **Accept anyway**, which sends `force` |
| Not enough left on an offer or order (400) | The server's message, and the request still waiting |
| No connection | "Can't reach the server…" |

## Acceptance criteria

- [x] Given requests of both kinds, then they show in one list, those waiting first.
- [x] Given a request someone else already handled, when answered, then the server's message shows and the screen
      refreshes.
- [x] Given more than is still needed, then `force` is sent only after a second confirmation.

## Not included

- Notifications of new requests (task B2 and after) and the Home to-do list (2.8).
- The order an accepted request becomes (2.7).
