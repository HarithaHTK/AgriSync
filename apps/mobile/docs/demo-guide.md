# Demo guide

A 10 minute demo of the mobile app, on phones, against the deployed backend. One story: a hotel needs tomatoes, a
wholesaler takes the order, a farmer covers what the wholesaler is short of, and the tomatoes reach the hotel.

| Role | Name in the demo | Bottom bar |
|---|---|---|
| Buyer | Lagoon Hotel | Home, Market, Demands, My stocks, More |
| Seller | Nimal Perera | Home, Market, Orders, My stocks, More |
| Supplier | Kamala Silva | Home, Market, My produce, Orders, More |

## Set up once, a few days before

1. **Deploy the backend.** The deployed API must be at least as new as the app. Merging to `main` deploys it and applies
   database changes (`.github/workflows/deploy-backend.yml`). Check that the run succeeded.
2. **Find its address** (needs the Azure CLI, or look up the Container App in the Azure portal):

   ```bash
   az containerapp show -n agrisync-dev-backend -g AgriSync --query properties.configuration.ingress.fqdn -o tsv
   ```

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

## On the day

Load fresh data on the same day as the demo, because its dates count from today. In Sri Lanka, do both after 5:30 am:
the server's day starts then.

```bash
DEMO_PASSWORD='<at least 8 characters>' node apps/backend/scripts/demo-data.mjs https://<address>
```

It prints three email addresses, such as `buyer.1208@example.com`, and a tag (`1208`). Running it again makes a new set.

> Demo posts and offers are on the real market, where other users can see them, until you clean up.

Then, 10 minutes before:

- [ ] Sign in on each phone. Don't let the phone fill in a saved password.
- [ ] Open **Home** on each. This also wakes the server and creates the day's reminders.
- [ ] Don't tap the bell yet: the unread count is worth showing.
- [ ] Turn on Do Not Disturb, raise the screen timeout, and mirror the phones if the audience is large.

What is already there:

| Role | Already there |
|---|---|
| Buyer | A carrot delivery on its way; a request for beans waiting for an answer |
| Seller | A carrot order due tomorrow; 40 kg of tomatoes in stock; carrots close to their best-before day |
| Supplier | Tomatoes in stock; a bean crop due in three days, partly on sale before harvest |

## The demo

Lists and Home don't update by themselves while you look at them. **Pull down to refresh** after switching phones.

| Time | Phone | Do | Say |
|---|---|---|---|
| 0:00 | Buyer | Show **Home**: what needs doing, the bell, the brief | "Each person opens the app and sees what to do today." |
| 0:45 | Buyer | **Demands** → **New demand** → Tomato, 100 kg, today → **Add demand** → **Add to market** | "The hotel says what it needs and who may see it." |
| 2:00 | Seller | **Market** → **Needs** → Lagoon Hotel's tomatoes → **Request to supply** → 100 kg at 220, today → **Send request** | "A wholesaler offers to supply it, at their price." |
| 3:00 | Buyer | Bell → the new request → **Accept request** → confirm | "The hotel decides. Now both sides have a record." |
| 3:45 | Seller | **Orders** → the tomato order → **Assign stock** → assign the 40 kg | "They have 40 kg. The app picks which stock to use first." |
| 4:30 | Seller | On the order: **Get the rest** → **Ask the market**, suppliers only | "60 kg short, so they ask farmers." |
| 5:00 | Supplier | **Market** → **Needs** → Nimal's tomatoes → **Request to supply** → 60 kg at 170, today → **Send request** | "A farmer can cover it." |
| 5:45 | Seller | Bell → the request → **Accept request** → confirm | "The farmer is now a supplier on this order." |
| 6:15 | Supplier | **Orders** → the tomatoes → **Assign stock** → assign 60 kg → **Mark delivered** → confirm | "The farmer sends them." |
| 7:00 | Seller | **My stocks** → **Incoming** → Kamala's tomatoes → **Into my stock** → **Receive** → quality **Good**, a best-before day → **Save check** | "Every delivery gets a lot code and a quality check." |
| 7:45 | Seller | **Orders** → the tomato order, now fully sourced → **Mark delivered** → confirm | "100 kg, from two sources, goes to the hotel." |
| 8:15 | Buyer | Bell, then **My stocks** → **In stock** → the tomatoes → **Inspect** → **Save check** | "The hotel checks what arrived. The story is complete." |
| 8:45 | Supplier | **My produce** → the beans: expected harvest, already on sale | "Farmers can sell before the harvest." |
| 9:15 | Seller | **My stocks** → the carrots; then **More** → **Notification settings** | "It warns before produce spoils, and people choose what to be told." |
| 9:30 | Seller | **Home** → **Ask** → "What should I do first today?" | "It answers from their own data. It can't change anything." |

If time is short, leave out the last three rows.

## If something goes wrong

| Problem | Do this |
|---|---|
| "Can't reach the server" | Check the phone's connection. Try again after a few seconds: an idle server can be slow to answer. |
| Something you just did isn't on the other phone | Pull down to refresh. |
| No **Ask** button or brief | AI isn't set up on the server. Skip it. |
| **Mark delivered** is missing | Part of the order has no stock yet. Assign or receive it first. |
| Many strangers' posts under **Needs** | Pick the one with the demo name. |
| The story is in a mess | Run the script again and sign in with the new addresses (about two minutes). |
| No internet at the venue | Use the backup below. |

**Backup.** Record the whole demo on one phone the day before. Or run everything on your laptop: `pnpm dev`, run the
script with `http://localhost:3001`, and start the app in an emulator as described in [AGENTS.md](../AGENTS.md).

## Afterwards

```bash
DEMO_PASSWORD='<the same password>' node apps/backend/scripts/demo-data.mjs https://<address> --cleanup <tag>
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
