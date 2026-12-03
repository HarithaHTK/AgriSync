import type { Metadata } from "next";
import { TradersPage } from "@/components/traders/traders-page";
import { requireSeller } from "@/lib/session";

export const metadata: Metadata = { title: "Traders · AgriSync Seller" };

/** Buyers, sellers and suppliers you deal with, and traders not on AgriSync yet to invite. */
export default async function SellerTradersPage() {
  const { user } = await requireSeller();
  return <TradersPage user={user} basePath="/seller" />;
}
