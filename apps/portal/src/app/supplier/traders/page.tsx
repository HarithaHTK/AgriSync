import type { Metadata } from "next";
import { TradersPage } from "@/components/traders/traders-page";
import { requireSupplier } from "@/lib/session";

export const metadata: Metadata = { title: "Traders · AgriSync Supplier" };

/** Buyers, sellers and suppliers you deal with, and traders not on AgriSync yet to invite. */
export default async function SupplierTradersPage() {
  const { user } = await requireSupplier();
  return <TradersPage user={user} basePath="/supplier" />;
}
