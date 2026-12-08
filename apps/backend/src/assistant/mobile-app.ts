import type { User } from "../generated/prisma/client.js";

/** The app's tabs and the rest of its More list, by role. Keep in step with apps/mobile/docs/product-scope.md. */
const SCREENS: Record<User["role"], { tabs: string; more: string }> = {
  SUPPLIER: { tabs: "Home, Market, My produce, Orders, More", more: "Requests received, My requests, My offers, My stocks, Notification settings, Profile" },
  SELLER: { tabs: "Home, Market, Orders, My stocks, More", more: "Requests received, My requests, My offers, Notification settings, Profile" },
  BUYER: { tabs: "Home, Market, Demands, My stocks, More", more: "Requests received, My requests, My offers, Orders, Notification settings, Profile" },
  ADMIN: { tabs: "none", more: "none" },
};

/** What the assistant is told about the phone app, in place of the open portal page. */
export function describeMobileApp(role: User["role"]): string {
  const { tabs, more } = SCREENS[role];
  return (
    `The user is in the AgriSync phone app, not the web portal. Its tabs are: ${tabs}. Under More: ${more}. ` +
    "Their initials at the top of Home open Profile, where they edit their name and email, change their password and sign out. " +
    "The bell beside the initials opens Notifications, about requests, answers, cancellations, crop problems, deliveries and " +
    "reminders. Notification settings, from there or under More, switches each of those on or off. There are no phone alerts yet. " +
    "Home lists what needs them now, under these headings: Weather warnings, Orders at risk, Purchases at risk, Requests to " +
    "answer, Orders to deliver, Harvests coming up, Stock to look at, Needed on the market. In the app they can answer and send requests, follow orders, " +
    "assign stock, inspect, sell and discard stock" +
    (role === "SUPPLIER" ? ", and plan, update, harvest and sell crops" : "") +
    ". Market in the app has two tabs: Needs, what others want supplied, and Produce, what others have for sale. " +
    (role === "BUYER"
      ? "From Produce they can request some for one of their demands that is still short. "
      : "From Produce they can request some for one of their orders or for their own stock. ") +
    (role === "BUYER"
      ? ""
      : "On an open order that is short, they can add a supplier they arranged it with, or ask the market for the rest. " +
        "Changing or removing a supplier's part is done on the web portal. " +
        "My stocks has an Incoming tab with what is still to come. There, or from the order, they receive a delivery into " +
        "their stock, or send an order's supply straight to the buyer. ") +
    (role === "BUYER"
      ? "On Demands they say what they need, add it to the market and follow how much is arranged and by whom. " +
        "A demand is for one of their products. When a supply arrives, they receive it from the demand or from My stocks, Incoming, " +
        "and check the new lot's quality. "
      : "") +
    "These are only on the web portal: insights charts, " +
    (role === "BUYER"
      ? "adding products, editing or deleting a demand, taking it off the market, demands in portions, receiving a different quantity than arranged, "
      : "stock demands, ") +
    "saved locations, prices, traders and settings for AI. " +
    "The screen is small and they may be outdoors: answer in a few short sentences or bullets, in plain everyday words, with no " +
    "tables and no emojis."
  );
}
