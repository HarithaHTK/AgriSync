# Product scope

The web portal is the office tool. The phone is for work that is urgent, on site, or done with the goods in hand. It is not
a copy of the portal.

| Role | Where they are | Main jobs on the phone |
|---|---|---|
| Supplier (farmer) | In the field, weak signal | Update crops, sell produce, answer requests, deliver |
| Seller (wholesaler) | Between farms, warehouse and buyers | Find demand, source orders, receive and deliver |
| Buyer (hotel, supermarket) | Purchasing desk, receiving door | Post demands, approve requests, receive and check goods |

Suppliers and sellers come first. Admins use the web portal only.

## Tabs

| Role | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Supplier | Home | Market | My produce | Orders | More |
| Seller | Home | Market | Orders | My stocks | More |
| Buyer | Home | Market | Demands | My stocks | More |

**More** is everything else for that role, in groups. **Requests:** Requests received, My requests. **Selling and stock:**
My stocks (supplier), Orders (buyer, for excess stock they sold). Your offers are My stocks' On market tab.

**Market, Orders and My stocks** have the web portal's tabs, named and ordered as there (M42). **Settings:** Notification settings, Locations, Profile.

**Profile** is also opened by the initials at the top of Home, and is where you sign out.

**Home** is a to-do list, not a dashboard: weather warnings, deals at risk, requests to answer, orders due, harvests coming
up, stock to inspect or use soon, and what the market is short of. A row opens the thing to act on. With nothing to do, it
says so. Above the list is the headline of today's brief, when the server has AI set up. Below it are the web portal home
page's charts (M43), and at the top the weather (M44).

## First release

Paths are under `/api`. `docs/openapi.yaml` has the full contract.

| Feature | Roles | What people can do | Main endpoints |
|---|---|---|---|
| Account | All | Register, sign in, edit profile, change password, sign out | `/auth/*` |
| Market: Products | All | Each product's demand against what's for sale and coming | `GET /market/insights` |
| Market: Demands & orders | Seller, supplier (buyers view only) | Browse demands and orders that need supply; send a supply request | `GET /feed`, `POST /supply-requests` |
| Market: Stocks, Produced | All | Browse buyers' and sellers' stock, and suppliers' produce; request part of an offer | `GET /offers`, `POST /offer-requests` |
| Requests received | All | Accept, or reject with a reason | `GET /supply-requests`, `GET /offer-requests`, `POST …/{id}/accept`, `POST …/{id}/reject` |
| My requests | All | Follow and withdraw | `GET /supply-requests/mine`, `GET /offer-requests/mine`, `POST …/{id}/withdraw` |
| My produce | Supplier | Plan a crop, update its status, record the harvest, sell before harvest | `/produce-plans`, `POST /produce-plans/{id}/status`, `POST /offers` |
| My offers (My stocks, On market) | All | See, edit, close | `GET /offers/mine`, `PATCH /offers/{id}` |
| Orders | All | See progress, assign stock, mark ready or delivered, cancel | `/orders`, `POST /orders/{id}/stock/preview`, `POST /orders/{id}/stock` |
| Orders: Placed by me | Seller, supplier | See what you bought on the market | `GET /offer-requests/mine` |
| My stocks: Released, Extra, Waste, Outgoing | All (by role, as on the portal) | See only | `GET /stock/allocations`, `GET /stock/lots`, `GET /stock/waste`, `GET /orders` |
| Sourcing an order | Seller first | Add a supplier piece; ask the market for the rest | `POST /orders/{id}/pieces`, `POST /feed/orders` |
| My stocks | All | See lots, find one by code, inspect, sell, discard | `/stock/lots`, `GET /stock/lots/by-code/{code}`, `PATCH …/inspection`, `POST …/market`, `POST …/discard`, `POST …/waste` |
| Receiving (seller, supplier) | Seller, supplier | See what's coming; receive into stock or straight to an order | `GET /stock/seller/incoming`, `POST /stock/seller/receive` |
| Demands | Buyer | Create (delivered all at once), publish, follow progress | `/demands`, `POST /feed` |
| Receiving (buyer) | Buyer | Mark a supply as supplied, which creates a lot, then inspect it | `GET /stock/incoming`, `PATCH /supplies/{id}/status` |
| Locations | All | List, add, edit, make default and delete places; the pin on a map or the phone's position (M45) | `/locations`, `GET /locations/regions` |
| Assistant | All | Ask about their own data, from a button on Home. It can't change anything | `GET /assistant/status`, `POST /assistant/chat/stream` |
| Today's brief | All | Read the day's headline on Home, written by AI from their own data; tap for the rest | `GET /assistant/status`, `GET /assistant/brief/stream` |
| Notifications | All | A list with a count on Home, and a switch per category. Push later | `features/notifications.md` |

### Keep these flows short

| Task | Steps |
|---|---|
| Answer a request | Open it from Home or a notification → accept → confirm |
| Send a supply request | Open a need → quantity, price and day (filled in where known) → send |
| Update a crop | Open the crop → choose the next status → save |
| Record a harvest | Open the crop → quantity and day → save (one more confirmation if it's less than was sold) |
| Assign stock | Open the order → see the lots the system picked → confirm |
| Receive and inspect | Open the delivery → received → quality and best-before → save |

## Rules the interface must reflect

The backend enforces these. The full list is in `docs/qa/business-rule-decisions.md`.

- Stock that expires first is used first. Uninspected and expired lots can't be used, so prompt for inspection on receipt.
- An order can be delivered only when it is fully sourced.
- When a seller cancels an order, the buyer's demand reopens and the suppliers' pieces are cancelled. Say so first.
- Deals on a failed or short crop are marked at risk (`planRisk`) and never cancelled automatically. Show this clearly to
  both sides.
- A discard can't be undone. Say so before confirming.

## Later

Phone number sign-in, self-service password reset, quick consumption entry, off-market deals with traders, price lists, buyers' supplier contacts and invites,
photos, demands in portions, sending actions while offline, Sinhala and Tamil, iOS release.

## Web only

Admin, system health, CSV import and export, managing products and categories, full insights, price history editing.

## Not in the product

Payments, invoices, delivery tracking, chat between people. Don't add screens or placeholders for them.
