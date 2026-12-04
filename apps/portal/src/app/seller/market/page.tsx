import { redirect } from "next/navigation";

/** Produced (supplier produce) moved into a tab on the seller Market page. */
export default function SellerMarketPage() {
  redirect("/seller/feed?tab=produced");
}
