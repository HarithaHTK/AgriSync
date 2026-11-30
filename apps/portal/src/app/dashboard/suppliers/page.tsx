import type { Metadata } from "next";
import { Message } from "primereact/message";
import { PageHeader } from "@/components/page-header";
import { SuppliersView } from "@/components/suppliers/suppliers-view";
import { backendFetch, requireBuyer } from "@/lib/session";
import type { Supplier } from "@/lib/types";

export const metadata: Metadata = { title: "Suppliers · AgriSync" };

/** The buyer's suppliers, and invites for them to join AgriSync as sellers. */
export default async function SuppliersPage() {
  const { user } = await requireBuyer();
  const res = await backendFetch("/api/suppliers").catch(() => null);
  const suppliers = res?.ok ? ((await res.json()) as Supplier[]) : [];

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="The people you buy from"
        breadcrumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Suppliers" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load your suppliers${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <SuppliersView suppliers={suppliers} buyerName={`${user.firstName} ${user.lastName}`} />
    </>
  );
}
