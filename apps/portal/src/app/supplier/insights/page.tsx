import { redirect } from "next/navigation";

/** Insights has its own pages (Business, Stocks, Market); the group's address opens Business. */
export default function SupplierInsightsPage() {
  redirect("/supplier/insights/business");
}
