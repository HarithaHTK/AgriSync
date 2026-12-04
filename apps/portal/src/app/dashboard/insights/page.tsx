import { redirect } from "next/navigation";

/** Insights has its own pages (Business, Stocks); the group's address opens Business. */
export default function InsightsPage() {
  redirect("/dashboard/insights/business");
}
