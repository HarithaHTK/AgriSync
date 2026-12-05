import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { TradersView } from "@/components/traders/traders-view";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { Trader } from "@/lib/types";

export const metadata: Metadata = { title: "Traders · AgriSync Supplier" };

/** The supplier's traders: everyone they buy stock from or sell stock to. */
export default async function SupplierTradersPage() {
  await requireSupplier();
  const res = await backendFetch("/api/traders").catch(() => null);
  const traders = res?.ok ? ((await res.json()) as Trader[]) : [];

  return (
    <>
      <PageHeader
        title="Traders"
        subtitle="The people you buy stock from and sell stock to"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Traders" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your traders${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <TradersView traders={traders} />
    </>
  );
}
