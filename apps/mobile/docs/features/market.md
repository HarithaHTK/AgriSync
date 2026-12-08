# Market: needs

Roadmap task: 2.1.

## Who and why

A supplier or seller needs to see what others are short of, and offer to supply part of it, while away from a desk.
Buyers see other buyers' demands, view only.

## Flow

1. Open **Market**, and search by product if the list is long.
2. Open a need.
3. **Request to supply**: quantity and day are filled in, enter a price, **Send request**.

## Screens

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

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /feed?status=OPEN` | |
| Which posts you've asked about | `GET /supply-requests/mine` | |
| Send a request | `POST /supply-requests` | Both of the above, also after a failure |

Missing from the API: nothing. There is no `GET /feed/{id}`, so a need is found in the open list.

## What can go wrong

| Situation | What the user sees |
|---|---|
| More than is still needed, or the post closed (400) | The server's message at the top of the form |
| A request is already pending (409) | The server's message at the top of the form |
| The post closed before it was opened | "This is no longer on the market." and a way back |
| No connection | "Can't reach the server…"; what was typed stays |
| Your requests can't be loaded | The needs still show, without chips. The server still refuses a duplicate |

## Acceptance criteria

- [x] Given open posts, when Market is opened, then each shows its product, what's still needed, who and when.
- [x] Given a typed product name, then only matching posts show.
- [x] Given a supplier or seller, when a request is sent, then "Request sent" shows and the need is marked as awaiting
      review.
- [x] Given a demand in portions, then the request names the chosen portion.
- [x] Given a buyer, then there is no way to send a request.

## Not included

- Stock and upcoming harvests (3.1), withdrawing a request (2.2), closed posts and a post's history (web portal).
