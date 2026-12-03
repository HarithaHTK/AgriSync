import { redirect } from "next/navigation";

/** Suppliers became Traders (buyers, sellers, suppliers and people not on AgriSync yet). */
export default function SuppliersPage() {
  redirect("/dashboard/traders");
}
