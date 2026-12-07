# My produce

Roadmap task: 2.3.

## Who and why

A supplier needs to record what they're growing, say how it's going, and record the harvest, so buyers know what is
coming.

## Flow

1. **My produce** → **Add crop**.
2. Open a crop → **Update crop**.
3. Pick what happened. Harvesting asks how much; if less was harvested than already sold, confirm it.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| My produce | `/produce` | Crops in the field first, next harvest on top: product, status (or risk), quantity, harvest days | Add crop |
| Add crop | `/produce/new` | Product, unit, expected harvest, harvest from. Under "More details": harvest until, planting day, field, notes | Add crop |
| Crop | `/produce/:id` | Status, expected, harvested, sold before harvest, days, field, notes, lot, offers on the market | Update crop, until harvested |
| Update crop | `/produce/:id/status` | The other statuses, what the chosen one needs, a note | Record harvest, or Save status |

- Update crop starts on the likely next step: planned to planted, growing to harvested, otherwise growing.
- A harvest starts with the expected quantity and today.
- **Failed** is confirmed first, saying what was already sold.
- Empty: "No crops yet. Add what you expect to grow."

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List and detail | `GET /produce-plans` | |
| Add a crop | `POST /produce-plans` | Crops, also after a failure |
| Update status, record a harvest | `POST /produce-plans/{id}/status` | Crops, also after a failure |

Missing from the API: nothing. A crop can't be fetched by id, so it is found in the list.

## What can go wrong

| Situation | What the user sees |
|---|---|
| Harvest short of what was sold (409) | The server's message, to confirm. Confirming sends `confirmShortfall` |
| Already harvested (409) | The server's message, and the crop as it now is |
| Dates in the wrong order, or not allowed from this status (400) | The server's message, with the input kept |
| No connection | "Can't reach the server…", with the input kept |

The API answers 409 both to ask about a short harvest and to refuse a second one. The app asks only if the refetched
crop is still not harvested. It never compares quantities itself.

## Acceptance criteria

- [x] Given crops, then those still in the field show first.
- [x] Given the required fields, when added, then the crop appears in the list.
- [x] Given less harvested than was sold, then the app asks before sending `confirmShortfall`.
- [x] Given a harvested crop, then there is no way to update it.

## Not included

- Editing or deleting a crop (web portal).
- Selling before harvest (2.4).
- Suggesting products from the catalogue.
