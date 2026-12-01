import type { Metadata } from "next";
import { Message } from "primereact/message";
import { FeedView } from "@/components/feed/feed-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSupplier } from "@/lib/session";
import type { FeedPost, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Market · AgriSync Supplier" };

/** The suppliers' feed: sellers' orders that need suppliers and buyers' demands shared with suppliers. */
export default async function SupplierFeedPage() {
  await requireSupplier();
  const [res, mine] = await Promise.all([
    backendFetch("/api/feed").catch(() => null),
    backendFetch("/api/supply-requests/mine").catch(() => null),
  ]);
  const posts = res?.ok ? ((await res.json()) as FeedPost[]) : [];
  const myRequests = mine?.ok ? ((await mine.json()) as SupplyRequest[]) : [];

  return (
    <>
      <PageHeader
        title="Market"
        subtitle="Sellers' orders that need suppliers, and buyers' demands shared with you"
        breadcrumbs={[{ label: "Dashboard", href: "/supplier" }, { label: "Market" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load the feed${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <FeedView posts={posts} myRequests={myRequests} viewer="SUPPLIER" requestsHref="/supplier/requests" />
    </>
  );
}
