import { redirect } from "next/navigation";

/** Insights has its own pages (Business, Stocks, Market, Weather); the group's address opens Business. */
export default function SellerInsightsPage() {
  redirect("/seller/insights/business");
}
