"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { useState } from "react";
import type { FeedPost, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";
import { FeedView } from "../feed/feed-view";
import { MarketView } from "./market-view";
import { MARKET_TABS, type MarketTab } from "./offer-utils";

const isOpen = (o: ProduceOffer) => o.status === "OPEN" && !o.expired && o.available > 0;

/** Tab labels and intros per viewer. Sellers request suppliers' produce; everything else is there to compare. */
const COPY = {
  SELLER: {
    sellers: {
      title: "Other sellers' stock",
      intro: "Stock other sellers have ready that no buyer has taken yet, with their prices. Compare it with your own; only buyers can request it.",
    },
    suppliers: {
      title: "Supplier produce",
      intro:
        "Produce suppliers have grown that no seller or buyer has taken yet. Request part of an offer for one of your orders; if the supplier accepts, they're added to the order as a confirmed supplier at their price.",
    },
  },
  SUPPLIER: {
    sellers: {
      title: "Sellers' stock",
      intro: "Stock sellers have ready that no buyer has taken yet, with their prices. Use it to see what's on offer and price your own produce.",
    },
    suppliers: {
      title: "Supplier produce",
      intro: "Produce other suppliers have grown that no seller or buyer has taken yet, with their prices. Compare it with your own under My produce.",
    },
  },
} as const;

/**
 * A seller's or supplier's Market in one place: what buyers need (for suppliers, also sellers' orders passed on from
 * buyers), what sellers have in stock and what suppliers have grown. Only sellers can request offers (suppliers'
 * produce, for an order); the rest is view only, to compare prices. The tab is kept in `?tab=`.
 */
export function MarketTabs({
  viewer,
  initialTab,
  posts,
  supplyRequests,
  offers,
  offerRequests = [],
  orders = [],
}: {
  viewer: "SELLER" | "SUPPLIER";
  initialTab: MarketTab;
  posts: FeedPost[];
  supplyRequests: SupplyRequest[];
  offers: ProduceOffer[];
  offerRequests?: OfferRequest[];
  orders?: SellerOrder[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<MarketTab>(initialTab);
  const sellerOffers = offers.filter((o) => o.posterRole === "SELLER");
  const supplierOffers = offers.filter((o) => o.posterRole === "SUPPLIER");
  const copy = COPY[viewer];

  function choose(next: MarketTab) {
    setTab(next);
    router.replace(next === "demands" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <TabView activeIndex={MARKET_TABS.indexOf(tab)} onTabChange={(e) => choose(MARKET_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-megaphone" label="Buyer demands" count={posts.filter((p) => p.status === "OPEN").length} />} />
        <TabPanel header={<TabHeader icon="pi pi-briefcase" label={copy.sellers.title} count={sellerOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-sun" label={copy.suppliers.title} count={supplierOffers.filter(isOpen).length} />} />
      </TabView>

      {tab === "demands" && (
        <FeedView posts={posts} myRequests={supplyRequests} viewer={viewer} requestsHref={viewer === "SELLER" ? "/seller/requests" : "/supplier/requests"} />
      )}
      {tab === "sellers" && <MarketView offers={sellerOffers} viewer="SELLER" readOnly title={copy.sellers.title} intro={copy.sellers.intro} />}
      {tab === "suppliers" &&
        (viewer === "SELLER" ? (
          <MarketView offers={supplierOffers} myRequests={offerRequests} viewer="SELLER" orders={orders} title={copy.suppliers.title} intro={copy.suppliers.intro} />
        ) : (
          <MarketView offers={supplierOffers} viewer="SELLER" readOnly title={copy.suppliers.title} intro={copy.suppliers.intro} />
        ))}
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
