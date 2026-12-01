"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { useState } from "react";
import type { FeedPost, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";
import { FeedView } from "../feed/feed-view";
import { MarketView } from "./market-view";
import { SELLER_MARKET_TABS, type SellerMarketTab } from "./offer-utils";

const isOpen = (o: ProduceOffer) => o.status === "OPEN" && !o.expired && o.available > 0;

/**
 * The seller's Market in one place: what buyers need, what other sellers have in stock (view only, to compare prices)
 * and what suppliers have grown that nobody has taken yet. The tab is kept in `?tab=` so links and refreshes keep it.
 */
export function SellerMarketTabs({
  initialTab,
  posts,
  supplyRequests,
  offers,
  offerRequests,
  orders,
}: {
  initialTab: SellerMarketTab;
  posts: FeedPost[];
  supplyRequests: SupplyRequest[];
  offers: ProduceOffer[];
  offerRequests: OfferRequest[];
  orders: SellerOrder[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<SellerMarketTab>(initialTab);
  const sellerOffers = offers.filter((o) => o.posterRole === "SELLER");
  const supplierOffers = offers.filter((o) => o.posterRole === "SUPPLIER");

  function choose(next: SellerMarketTab) {
    setTab(next);
    router.replace(next === "demands" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <TabView
        activeIndex={SELLER_MARKET_TABS.indexOf(tab)}
        onTabChange={(e) => choose(SELLER_MARKET_TABS[e.index])}
        className="app-tabs mb-3"
        renderActiveOnly
      >
        <TabPanel header={<TabHeader icon="pi pi-megaphone" label="Buyer demands" count={posts.filter((p) => p.status === "OPEN").length} />} />
        <TabPanel header={<TabHeader icon="pi pi-briefcase" label="Other sellers' stock" count={sellerOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-sun" label="Supplier produce" count={supplierOffers.filter(isOpen).length} />} />
      </TabView>

      {tab === "demands" && <FeedView posts={posts} myRequests={supplyRequests} viewer="SELLER" requestsHref="/seller/requests" />}
      {tab === "sellers" && (
        <MarketView
          offers={sellerOffers}
          viewer="SELLER"
          readOnly
          title="Other sellers' stock"
          intro="Stock other sellers have ready that no buyer has taken yet, with their prices. Compare it with your own; only buyers can request it."
        />
      )}
      {tab === "suppliers" && (
        <MarketView
          offers={supplierOffers}
          myRequests={offerRequests}
          viewer="SELLER"
          orders={orders}
          title="Supplier produce"
          intro="Produce suppliers have grown that no seller or buyer has taken yet. Request part of an offer for one of your orders; if the supplier accepts, they're added to the order as a confirmed supplier at their price."
        />
      )}
    </>
  );
}

function TabHeader({ icon, label, count }: { icon: string; label: string; count: number }) {
  return (
    <span className="flex align-items-center gap-2">
      <i className={icon} />
      {label}
      <Tag value={String(count)} severity={count > 0 ? "success" : "secondary"} rounded />
    </span>
  );
}
