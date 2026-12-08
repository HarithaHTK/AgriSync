# Notifications

Roadmap tasks: B2 (API) and 5.1 (app). Push through Firebase is a later task.

## Who and why

Everyone needs to know when someone else did something that affects them, or when something of theirs is almost due,
without opening each screen to check.

## Flow

1. Home shows a bell with the number of unread notifications.
2. The bell opens **Notifications**, newest first.
3. Tapping one marks it read and opens what it is about.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Home | `/home` | The bell, with the unread count ("99+" above 99) | |
| Notifications | `/home/notifications` | What happened, when, and which are unread | Mark all as read |
| Notification settings | `/notifications/settings` | A switch for each category | |

- Settings are also under **More → Settings**.
- The list is part of the Home tab, so what a notification opens can be a tab's own screen.
- A switched-off category creates nothing. Switching it on again affects only what happens afterwards.
- The count is read when the app opens or comes back, on pull to refresh, and after leaving Notifications. It is not
  polled.
- Empty: "No notifications. Requests, answers, deliveries and reminders show here."

## What people are told

| Category | Type | When | Who | Opens |
|---|---|---|---|---|
| New requests | `SUPPLY_REQUEST_RECEIVED` | Someone offers to supply your demand or order | Buyer, seller | The request received |
| | `OFFER_REQUEST_RECEIVED` | Someone asks to buy your produce | Whoever posted it | The request received |
| Answers | `REQUEST_ACCEPTED`, `REQUEST_REJECTED` | Your request is answered | Requester | Your request |
| | `REQUEST_CLOSED` | Your waiting request closes: the post or offer went away or sold out | Requester | Your request |
| Order changes | `ORDER_CANCELLED` | The seller cancels the order for your supply | Buyer | The demand |
| | `SUPPLY_CANCELLED` | The buyer cancels or removes the supply | Seller | The order |
| | `PART_CANCELLED` | A supplier's part of an order is cancelled or removed, by either side | The other side | The order |
| Crop problems | `CROP_FAILED`, `CROP_SHORT` | A crop you asked for failed, or came in short | Requester | Your request |
| Deliveries | `DELIVERED` | The other side marks it delivered | Whoever receives | The demand or order |
| | `RECEIVED` | The other side marks it received | Whoever supplied | The order or offer |
| Reminders | `ORDER_DUE` | Your open order is due today or tomorrow | Seller, supplier | The order |
| | `DELIVERY_DUE` | A supply to you is due today or tomorrow | Buyer, seller | Receive |
| | `HARVEST_DUE` | A crop's harvest starts within 3 days | Supplier | The crop |
| | `STOCK_EXPIRING` | A lot is within 2 days of best-before | Anyone with stock | The lot |

- Never about your own action, and one event gives a person one notification.
- Off-market traders have no account, so nothing is sent to or about them.
- Reminders are written when the app asks for the count or the list, once each. There is no scheduled job. Push will
  need one.
- Notifications older than 90 days are deleted.
- The server sends the type and the facts (who, product, quantity, day, reason). The app writes the sentence, so it can
  be translated.
- Opening something your account has no screen for in the app only marks it read.

## API

| Action | Endpoint | Refetch afterwards |
|---|---|---|
| List, a page at a time | `GET /notifications?before=<id>` | |
| Unread count | `GET /notifications/unread-count` | |
| Mark one read | `POST /notifications/:id/read` | Count, list |
| Mark all read | `POST /notifications/read-all` | Count, list |
| Categories | `GET /notifications/settings` | |
| Switch one | `PATCH /notifications/settings` | |

## What can go wrong

| Situation | What the user sees |
|---|---|
| No connection | "Can't reach the server…" with a retry. The bell shows no number |
| What it is about is gone | That screen's own message |

## Acceptance criteria

- [x] Given a request on my post, when I open Home, then the bell counts it and tapping the notification opens it.
- [x] Given my request is rejected, then I am told with the reason.
- [x] Given a category switched off, when its event happens, then nothing is added.
- [x] Given a lot near best-before, then one reminder appears, however often the count is read.
- [x] Given unread notifications, when I mark all as read, then the bell shows no number.

## Not included

- Push messages and phone tray alerts.
- Notifications in the web portal.
- New posts on the market, and weather warnings.
