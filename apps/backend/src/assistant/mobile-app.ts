import type { User } from "../generated/prisma/client.js";

/** The app's tabs and the rest of its More list, by role. Keep in step with apps/mobile/docs/product-scope.md. */
const SCREENS: Record<User["role"], { tabs: string; more: string }> = {
  SUPPLIER: { tabs: "Home, Market, My produce, Orders, More", more: "Requests received, My requests, My offers, My stocks, Profile" },
  SELLER: { tabs: "Home, Market, Orders, My stocks, More", more: "Requests received, My requests, My offers, Profile" },
  BUYER: { tabs: "Home, Market, My stocks, More", more: "Requests received, My requests, My offers, Orders, Profile" },
  ADMIN: { tabs: "none", more: "none" },
};

/** What the assistant is told about the phone app, in place of the open portal page. */
export function describeMobileApp(role: User["role"]): string {
  const { tabs, more } = SCREENS[role];
  return (
    `The user is in the AgriSync phone app, not the web portal. Its tabs are: ${tabs}. Under More: ${more}. ` +
    "Home lists what needs them now, under these headings: Weather warnings, Orders at risk, Purchases at risk, Requests to " +
    "answer, Orders to deliver, Harvests coming up, Stock to look at, Needed on the market. In the app they can answer and send requests, follow orders, " +
    "assign stock, inspect, sell and discard stock" +
    (role === "SUPPLIER" ? ", and plan, update, harvest and sell crops" : "") +
    ". Market in the app shows what others need, not what they sell. " +
    "These are only on the web portal: insights charts, browsing produce for sale, creating demands, receiving deliveries, " +
    "saved locations, prices, traders and settings for AI. " +
    "The screen is small and they may be outdoors: answer in a few short sentences or bullets, in plain everyday words, with no " +
    "tables and no emojis."
  );
}
