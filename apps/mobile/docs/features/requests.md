# My requests

Roadmap task: 2.2.

## Who and why

Anyone who has asked to supply something, or for someone's produce, needs to see the answer and to take the request back
while it's still waiting.

## Flow

1. **More** → **My requests**.
2. Open a request.
3. **Withdraw request** → confirm.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| My requests | `/requests` | Both kinds, newest first: product, supply or buy, quantity and price, who, delivery day, status | |
| Request | `/requests/:id` | The same, when it was sent, your message, the reason if rejected, what the status means | Withdraw request, while awaiting review |

- A deal whose crop failed or came in short shows "Crop failed" or "Harvest short" in place of the status in the list,
  and both on its screen, with what to do.
- The list is fetched again each time the screen is opened.
- No total is shown: the API doesn't give one.
- Empty: "No requests yet. Requests you send from Market appear here." and **Open Market**.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /supply-requests/mine`, `GET /offer-requests/mine` | |
| Withdraw | `POST /supply-requests/{id}/withdraw` or `POST /offer-requests/{id}/withdraw` | Both lists, also after a failure |

Missing from the API: nothing. Neither kind can be fetched by id, so a request is found in the lists.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Answered before it was withdrawn (400) | The server's message, then the new status |
| Either list can't be loaded | The error with a retry, not half a list |
| No connection when withdrawing | "Can't reach the server…" |

## Acceptance criteria

- [x] Given requests of both kinds, then they show in one list, newest first.
- [x] Given a request awaiting review, when withdrawn and confirmed, then it shows as withdrawn.
- [x] Given any other status, then there is no way to withdraw.

## Not included

- Answering requests received (2.5).
- Changing what a request on an offer is for, or listing bought stock (web portal).
