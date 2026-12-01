import type { Metadata } from "next";
import { Message } from "primereact/message";
import { FeedView } from "@/components/feed/feed-view";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireSeller } from "@/lib/session";
import type { FeedPost, SupplyRequest } from "@/lib/types";

export const metadata: Metadata = { title: "Feed · AgriSync Seller" };

/** The AgriSync feed: demands buyers have published, open ones first. Closed posts stay for transparency. */
export default async function SellerFeedPage() {
  await requireSeller();
  const [res, mine] = await Promise.all([
    backendFetch("/api/feed").catch(() => null),
    backendFetch("/api/supply-requests/mine").catch(() => null),
  ]);
  const posts = res?.ok ? ((await res.json()) as FeedPost[]) : [];
  const myRequests = mine?.ok ? ((await mine.json()) as SupplyRequest[]) : [];

  return (
    <>
      <PageHeader
        title="Buyer feed"
        subtitle="What buyers on AgriSync still need"
        breadcrumbs={[{ label: "Dashboard", href: "/seller" }, { label: "Buyer feed" }]}
      />
      {!res?.ok && (
        <Message
          severity="error"
          text={`Could not load the feed${res?.status ? ` (HTTP ${res.status})` : ""}.`}
          className="w-full justify-content-start mb-3"
        />
      )}
      <FeedView posts={posts} myRequests={myRequests} viewer="SELLER" requestsHref="/seller/requests" />
    </>
  );
}
