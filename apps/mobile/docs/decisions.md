# Decisions

Newest at the bottom. To change one, add a new entry that replaces it. **Owner** means the product owner confirmed it;
**Proposed** means it is the working default and can be challenged.

| # | Date | Decision | Why | Status |
|---|---|---|---|---|
| M1 | 2026-12-06 | One app for all three roles; suppliers and sellers first | Most screens are shared, and they work away from a desk | Owner |
| M2 | 2026-12-06 | Android first, iOS later from the same code | Most likely phone for the first users | Owner |
| M3 | 2026-12-06 | English at launch, all text in ARB files | Sinhala and Tamil can be added without rework | Owner |
| M4 | 2026-12-06 | Offline viewing only; every action needs a connection | The server checks quantities and locks records when people act | Owner |
| M5 | 2026-12-06 | Push notifications in the first release | Requests and cancellations are urgent, and nothing alerts people today | Owner |
| M6 | 2026-12-06 | Mobile work may change the backend, with additive changes only | The portal uses the same API | Owner |
| M7 | 2026-12-06 | One shared login per buyer organisation | Several users per organisation needs a data-model change | Owner |
| M8 | 2026-12-06 | No photos and no payments in the first release | The backend has no file storage or payment records | Owner |
| M9 | 2026-12-06 | Primary colour is green from the logo, darkened to `#347614` | Brand; the exact logo green is too light behind white text | Owner |
| M10 | 2026-12-06 | Light and dark themes, following the phone | Cheap now, costly to add later | Owner |
| M11 | 2026-12-06 | No CI; `tool/check.sh` is run locally before every commit | Owner's preference | Owner |
| M12 | 2026-12-06 | Plain interface: no gradients, emojis or decoration; short flows | Owner's direction; suits the users | Owner |
| M13 | 2026-12-06 | Riverpod, go_router, and a client generated from OpenAPI | Little boilerplate, and agents can't invent API fields | Proposed |
| M14 | 2026-12-06 | No domain layer in the app | The backend holds the rules | Proposed |
| M15 | 2026-12-06 | The phone's own font | Familiar, no download, covers Sinhala and Tamil | Proposed |
| M16 | 2026-12-06 | Sign in with email and password only; no phone number sign-in in the first release | The users have email | Owner |
| M17 | 2026-12-06 | An admin resets forgotten passwords; no self-service reset in the first release | Already works on the web portal | Owner |
| M18 | 2026-12-06 | An account can't be deleted until its orders are delivered or cancelled | Other people depend on open orders | Owner |
| M19 | 2026-12-06 | One branch and one pull request per roadmap task | Owner asked for clear branches | Owner |
| M20 | 2026-12-06 | The look in the widget gallery is approved; feature screens reuse those widgets | Keeps every screen consistent | Owner |
| M21 | 2026-12-06 | "Forgot password?" shows no email address or phone number | Owner's preference | Owner |
| M22 | 2026-12-06 | Agents push task branches; the owner opens and merges every pull request | Owner decides when work reaches `main` | Owner |
| M23 | 2026-12-07 | The API client is generated as plain Dart on `dio`, without retrofit, json_serializable or build_runner | One command instead of two, four fewer packages, same result | Proposed |
| M24 | 2026-12-07 | Only dropped reads are repeated automatically; Riverpod's retry is off | Repeating a write could do it twice, and ten retries would strain weak connections | Proposed |
| M25 | 2026-12-07 | The sign-in and register screens show the logo, the tagline "From farm to buyer, in sync" and the portal's one-line description. In the dark theme the logo sits on a light panel, because its lettering is dark green | Owner asked for the same branding as the web portal. The logo is the brand, not an illustration, so "Never do this" doesn't apply. The portal's gradient text is not copied | Owner |
| M26 | 2026-12-07 | Replaces where M25 puts the branding. The logo, tagline and description are on a splash screen shown for 2 seconds (longer if the saved sign-in is still being checked). Sign-in is a card like the portal's: small logo, "Sign in to AgriSync", the fields and "Continue". No "Remember me" and no Google button; "Sign Up" comes with task 1.2. The button is inside the card, not fixed to the bottom | Owner asked for it to match the web portal | Owner |
| M27 | 2026-12-07 | Register is a card like sign-in: account type (none preselected), first and last name, email, password and its confirmation, and a required "I agree to the Privacy Policy". The policy doesn't exist yet, so the link says so; task 6.2 replaces it | Owner chose to match the web form; no preselection so nobody gets the wrong kind of account | Owner |
| M28 | 2026-12-07 | Every tab and More row for a role is shown from the start. A screen that isn't built says so and points to the web portal. Signing out asks first | Owner chose to see the full layout now; each later task replaces one placeholder. A stray tap shouldn't cost someone a sign-in | Owner |
| M29 | 2026-12-08 | Requests received is its own row at the top of More, apart from My requests | Answering is a different job from following what you sent, and Home (2.8) and notifications will link to it | Proposed |
| M30 | 2026-12-08 | Home loads from one call, `GET /home`, and the server decides what needs attention. It also shows harvests coming up, what the market is short of, and weather warnings | Five calls for whole lists were slow on a weak signal. The owner chose the additions; the limits (14 days, 50 mm of rain in a day) are working defaults in `home-rules.ts` | Owner |
| M31 | 2026-12-08 | The portal's AI assistant is in the app, behind a floating **Ask** button on Home. The conversation isn't saved. The app talks to our server, never to the MCP server or the AI directly | Owner asked for it. The server already gives the assistant the MCP server's read-only tools, and no AI key can be in the app | Owner |
| M32 | 2026-12-08 | The portal's daily brief is in the app: its headline at the top of Home, the rest on its own screen. Home never waits for it, and hides it if it fails | Owner chose a headline over the whole brief, so the to-do list stays in view. Writing one takes about 10 seconds | Owner |
| M33 | 2026-12-08 | Three small dots fade in turn while the AI writes the brief or an answer. Nothing else in the app moves | Owner asked for it. An answer takes many seconds, and still text looks stuck | Owner |
| M34 | 2026-12-08 | Market has two tabs, **Needs** and **Produce**, with one search. Stock and upcoming harvests are one list, and each row says which it is | One place for both sides of the market, without another bottom tab | Proposed |
| M35 | 2026-12-08 | What is on its way is a second tab of My stocks, for sellers and suppliers. A supplier's own crop in that list opens the crop, where harvest is already recorded | It becomes stock, so it's looked for there. One way to harvest, not two | Proposed |
| M36 | 2026-12-08 | A demand in the app is for one of the buyer's products, wanted all at once. Adding products, editing or deleting a demand and taking it off the market stay on the web portal | Product scope keeps product management on the web and leaves portions for later. A new buyer must visit the portal once before their first demand | Proposed |
| M37 | 2026-12-08 | A buyer has an Incoming tab in My stocks like sellers, and can also receive from the demand. The whole quantity is received; a different amount is changed on the web portal first | One place to look at the receiving door. The status call has no quantity, and changing it separately could leave things half done | Proposed |
| M38 | 2026-12-08 | Home shows your initials, which open Profile. Profile shows who you are, with Edit profile and Change password in sections and Sign out at the bottom. More is grouped (Requests, Selling and stock, Settings) with an icon on each row, and no longer has Sign out or the widget gallery. Users get no phone number | Owner asked for it. Row icons and the initials circle are the exception to the design rule against decoration | Owner |
| M39 | 2026-12-08 | Notifications come first as a list inside the app: stored by the API, with a count on Home and a switch for each category. A switched-off category writes nothing. Reminders are written when the app asks, with no scheduled job. Push through Firebase is a later task (B8) | Owner chose to leave Firebase for now. Nobody can see an in-app reminder before the app asks, so a scheduler isn't needed yet | Owner |
| M40 | 2026-12-09 | Updates the look approved in M20: rows in rounded, inset groups, rounder corners, large titles on tabs, the quantity in dark text, lighter field outlines, a soft search box and a filled icon for the selected tab. Layout, main colours and the phone's own font (M15) stay | Owner asked for a more premium feel without changing the overall design | Owner |
| M41 | 2026-12-09 | Replaces "Nothing else in the app moves" in M33. Short movements, under 250 ms, may show what changed. They stop when animations are turned off on the phone | Owner agreed. The app felt still when tapped | Owner |
