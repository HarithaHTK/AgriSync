# Demo guide

A 10 minute demo of the mobile app, on phones, against the deployed backend, starting from three new accounts with
nothing in them. One story: a farmer harvests tomatoes, a hotel needs some, a wholesaler takes the order and gets them
from the farmer, and they reach the hotel.

| Role | Name in the demo | Bottom bar |
|---|---|---|
| Buyer | Lagoon Hotel | Home, Market, Demands, My stocks, More |
| Seller | Nimal Perera | Home, Market, Orders, My stocks, More |
| Supplier | Kamala Silva | Home, Market, My produce, Orders, More (My stocks is here) |

## Set up once, a few days before

1. **Deploy the backend.** The deployed API must be at least as new as the app. Merging to `main` deploys it and applies
   database changes (`.github/workflows/deploy-backend.yml`). Check that the run succeeded.
2. **Find its address** (needs the Azure CLI, or look up the Container App in the Azure portal):

   ```bash
   az containerapp show -n agrisync-dev-backend -g AgriSync --query properties.configuration.ingress.fqdn -o tsv
   ```

   You also need the web portal's address, for one step below. Run the same command with
   `agrisync-dev-frontend` as the name.

3. **Build the app** from the same code, with that address and no `/api` at the end:

   ```bash
   cd apps/mobile
   flutter build apk --release --dart-define=API_BASE_URL=https://<address>
   ```

4. **Install** `build/app/outputs/flutter-apk/app-release.apk` on each phone (`adb install -r <file>`, or send the file
   to the phone). It is signed with a debug key, which is fine for a demo and not for the Play Store.
5. **Check the AI features.** "Ask" and "Today's brief" show only if the server has AI set up (`GEMINI_API_KEY` or
   Vertex AI). Without it, skip the last step of the demo.

Three phones work best, one per role. With fewer, sign out under **More** → **Profile** and sign in as the next person,
and allow a few extra minutes.

## Create the accounts

Do this before the audience arrives, and use new accounts for every run, including practice runs. Pick a short tag for
the run, such as `1209a`, and one password of at least 8 characters.

1. On each phone, tap **Sign up** and fill in the row below. Agree to the privacy policy, then **Continue**.

   | Phone | What best describes you? | First name | Last name | Email |
   |---|---|---|---|---|
   | Buyer | Buyer | Lagoon | Hotel | `buyer.<tag>@example.com` |
   | Seller | Seller | Nimal | Perera | `seller.<tag>@example.com` |
   | Supplier | Supplier | Kamala | Silva | `supplier.<tag>@example.com` |

2. **Add the buyer's product on the web portal.** The app can't do this yet. Sign in to the portal as the buyer, open
   **Products** → **Add product**, and add `Tomato` with the unit `kg`. Without it, **New demand** has nothing to choose.

Keep to these email addresses so that the [cleanup](#afterwards) can find the accounts. To show signing up as part of
the demo, leave the supplier's account until then and allow an extra minute.

Then:

- [ ] Open **Home** on each phone. This also wakes the server.
- [ ] On the buyer's phone, open **Demands** → **New demand**, check that Tomato can be chosen, and go back.
- [ ] Turn on Do Not Disturb, raise the screen timeout, and mirror the phones if the audience is large.

In Sri Lanka, run the demo after 5:30 am: the server's day starts then.

> What you add to the market is on the real market, where other users can see it, until you clean up.

## The demo

Lists and Home don't update by themselves while you look at them. **Pull down to refresh** after switching phones.
Where a step says "today", use today for every date.

| Time | Phone | Do | Say |
|---|---|---|---|
| 0:00 | Supplier | Show **Home**, still empty | "This is a farmer who has just joined." |
| 0:15 | Supplier | **My produce** → **Add crop** → Tomato, kg, 120, harvest from today → **Add crop** | "They record what they are growing." |
| 1:00 | Supplier | On the crop: **Update crop** → Harvested → 120 → **Record harvest** | "The harvest becomes stock." |
| 1:30 | Supplier | Open the crop's lot → **Inspect** → Good, a best-before day → **Save check** | "Every lot gets a code and a quality check." |
| 2:15 | Buyer | **Demands** → **New demand** → Tomato, 100 kg, today → **Add demand** → **Add to market** | "The hotel says what it needs and who may see it." |
| 3:00 | Seller | **Market** → **Needs** → Lagoon Hotel's tomatoes → **Request to supply** → 100 kg at 220, today → **Send request** | "A wholesaler offers to supply it, at their price." |
| 3:45 | Buyer | Bell → the new request → **Accept request** → confirm | "The hotel decides. Now both sides have a record." |
| 4:15 | Seller | **Orders** → the tomatoes → **Get the rest** → **Ask the market**, suppliers only | "The wholesaler has no stock, so they ask farmers." |
| 5:00 | Supplier | **Market** → **Needs** → Nimal's tomatoes → **Request to supply** → 100 kg at 170, today → **Send request** | "The farmer has just harvested, so they offer." |
| 5:45 | Seller | Bell → the request → **Accept request** → confirm | "The farmer is now a supplier on this order." |
| 6:15 | Supplier | **Orders** → the tomatoes → **Assign stock** → assign 100 kg → **Mark delivered** → confirm | "The app picks the stock, and the farmer sends it." |
| 7:00 | Seller | **My stocks** → **Incoming** → Kamala's tomatoes → **Into my stock** → **Receive** → Good, a best-before day → **Save check** | "The wholesaler records and checks what arrived." |
| 7:45 | Seller | **Orders** → the tomatoes → **Mark delivered** → confirm | "And sends it to the hotel." |
| 8:15 | Buyer | Bell, then **My stocks** → **In stock** → the tomatoes → **Inspect** → **Save check** | "The hotel checks it. The story is complete." |
| 8:45 | Supplier | **My produce** → **Add crop** → Beans, kg, 60, harvest in three days → **Add crop** → **Sell before harvest** → 30 kg at 260 → **Add to market** | "Farmers can also sell before the harvest." |
| 9:30 | Seller | **Home** → **Ask** → "What did I deliver today?" | "It answers from their own data. It can't change anything." |

If time is short, leave out the last two rows. If there is time left, show **More** → **Notification settings**: people
choose what to be told.

## If something goes wrong

| Problem | Do this |
|---|---|
| "Can't reach the server" | Check the phone's connection. Try again after a few seconds: an idle server can be slow to answer. |
| Signing up says the email is taken | Use a new tag. |
| **New demand** says you have no products | Add Tomato on the portal as the buyer, then open the screen again. |
| Something you just did isn't on the other phone | Pull down to refresh. |
| **Assign stock** finds no stock | The farmer's lot still needs its quality check: **More** → **My stocks**. |
| **Mark delivered** is missing | Part of the order has no stock yet. Assign or receive it first. |
| No **Ask** button or brief | AI isn't set up on the server. Skip it. |
| Many strangers' posts under **Needs** | Pick the one with the demo name. |
| The story is in a mess | Start again with a new tag (about five minutes). |
| No internet at the venue | Use the backup below. |

**Backup.** Record the whole demo on one phone the day before. Or run everything on your laptop: `pnpm dev` (the portal
is then at `http://localhost:3000`) and start the app in an emulator as described in [AGENTS.md](../AGENTS.md).

## Shortcut: accounts with data already in them

To show full screens instead of empty ones, or when there is no time to sign up, load a set with a script, on the day of
the demo:

```bash
DEMO_PASSWORD='<password>' node apps/backend/scripts/demo-data.mjs https://<address>
```

It prints three email addresses and their tag. The seller then already has 40 kg of tomatoes, so in the story assign
those first, and ask the market for 60 kg. The farmer already has tomatoes and the product exists, so skip the first
three rows and the portal step.

## Afterwards

From the repo root, with the run's tag and password:

```bash
DEMO_PASSWORD='<password>' node apps/backend/scripts/demo-data.mjs https://<address> --cleanup <tag>
```

This closes that run's offers, removes its posts and cancels its open orders. The three accounts and their history
stay, because accounts can't be deleted yet.

## Likely questions

| Question | Answer |
|---|---|
| Do people get notifications with the app closed? | Not yet. They are inside the app; push notifications are planned. |
| Is there a web version? | Yes, a portal using the same data. Some things are only there for now, such as adding a buyer's products. |
| Sinhala or Tamil? | English for now. The app is built so they can be added. |
| iPhone? | Android first. The iPhone build hasn't been tested. |
| Is the AI making decisions? | No. It only reads the person's own data and answers. |
