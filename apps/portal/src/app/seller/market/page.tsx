import { redirect } from "next/navigation";

/** Supplier produce moved into a tab on the seller Market page. */
export default function SellerMarketPage() {
  redirect("/seller/feed?tab=suppliers");
}
