import type { Metadata } from "next";
import { TradersPage } from "@/components/traders/traders-page";
import { requireBuyer } from "@/lib/session";

export const metadata: Metadata = { title: "Traders · AgriSync" };

/** Buyers, sellers and suppliers you deal with, and traders not on AgriSync yet to invite. */
export default async function BuyerTradersPage() {
  const { user } = await requireBuyer();
  return <TradersPage user={user} basePath="/dashboard" />;
}
