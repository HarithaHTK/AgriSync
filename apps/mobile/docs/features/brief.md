# Today's brief

Roadmap task: 2.8c.

## Who and why

Someone opening the app in the morning reads one or two lines that say what matters most today, written by AI from their
own data. It is the portal dashboard's brief: the same text, from the same server.

## Flow

1. Open the app. The headline is at the top of Home.
2. Tap it for the rest: market, produce (suppliers), business, stocks and weather.
3. Tap **Ask about this** to ask the assistant.

## Screens

| Screen | Path | Shows | Main action |
|---|---|---|---|
| Home | `/home` | The headline, and when it was written | Opens the brief |
| Today's brief | `/brief` | The headline and each part | Ask about this |

- The text appears as it is written, which takes about 10 seconds the first time. The to-do list doesn't wait for it.
- It is loaded again with Home once it is 30 minutes old, which is how long the server keeps one. **Write again** asks for a
  new one now.
- Hidden when the server has no AI set up, and for people who turned AI briefs off on the web portal.

## API

| Action | Endpoint |
|---|---|
| Whether to show it | `GET /assistant/status` (`briefs`) |
| Read it | `GET /assistant/brief/stream` |
| Write again | `GET /assistant/brief/stream?refresh=true` |

## What can go wrong

| Situation | What the user sees |
|---|---|
| It can't be written | Home: nothing, and it tries again with the next reload. The brief's screen: the reason and **Try again** |
| A new one can't be written | The earlier one, with the reason |

## Acceptance criteria

- [x] Given AI on the server, when Home opens, then the headline is at the top and the to-do list doesn't wait for it.
- [x] Given the headline, when tapped, then the rest shows.
- [x] Given a failure, then Home works as before, without the brief.
- [x] Given briefs turned off, then there is no brief and none is written.

## Not included

- The portal's briefs on its Market, Insights and Selling pages.
- Turning briefs off in the app.
