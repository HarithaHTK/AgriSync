"use client";

import { usePathname, useRouter } from "next/navigation";
import { InputSwitch } from "primereact/inputswitch";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { useEffect, useMemo, useState } from "react";
import type { Demand, FeedPost, OfferPosterRole, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";
import { FeedView } from "../feed/feed-view";
import { MarketView } from "./market-view";
import { MARKET_TABS, type MarketTab } from "./offer-utils";

const isOpen = (o: ProduceOffer) => o.status === "OPEN" && !o.expired && o.available > 0;

/** Remembers the "Show my posts" choice in this browser only. */
const SHOW_MINE_KEY = "agrisync.market.showMine";
function readShowMine(): boolean {
  try {
    return window.localStorage.getItem(SHOW_MINE_KEY) === "1";
  } catch {
    return false;
  }
}
function writeShowMine(on: boolean) {
  try {
    window.localStorage.setItem(SHOW_MINE_KEY, on ? "1" : "0");
  } catch {
    // Storage blocked (private window, etc.): the toggle still works for this visit.
  }
}

type Viewer = "BUYER" | "SELLER" | "SUPPLIER";

/** Who can request offers on which tab (matches the backend's REQUESTABLE_FOR). Feed posts are requested elsewhere. */
const REQUESTABLE: Record<Viewer, OfferPosterRole[]> = {
  BUYER: ["BUYER", "SELLER", "SUPPLIER"],
  SELLER: ["BUYER", "SELLER", "SUPPLIER"],
  SUPPLIER: ["BUYER", "SELLER", "SUPPLIER"],
};

/** Tab labels and intros per viewer. */
const COPY = {
  BUYER: {
    buyers: {
      title: "Buyers' stock",
      intro:
        "Extra stock other buyers want to sell. Request part of it for one of your demands; if the buyer accepts, it's added to your supplies at their price.",
    },
    sellers: {
      title: "Sellers' stock",
      intro:
        "Stock sellers have ready that no buyer has taken yet. Found something you need? Request part of it for one of your demands; if the seller accepts, it's added to your supplies at their price.",
    },
    suppliers: {
      title: "Supplier produce",
      intro:
        "Produce suppliers have grown that no seller or buyer has taken yet. Request part of it for one of your demands; if the supplier accepts, it's added to your supplies at their price.",
    },
  },
  SELLER: {
    buyers: {
      title: "Buyers' stock",
      intro:
        "Extra stock buyers want to sell. Request part of it to fill one of your orders (they're added to the order as a confirmed supplier), or for your own stock to list under My produce.",
    },
    sellers: {
      title: "Other sellers' stock",
      intro:
        "Stock other sellers have ready that no buyer has taken yet. Request part of it to fill one of your orders (they're added to the order as a confirmed supplier), or to build up your own stock and list it under My produce.",
    },
    suppliers: {
      title: "Supplier produce",
      intro:
        "Produce suppliers have grown that no seller or buyer has taken yet. Request part of an offer for one of your orders (the supplier is added to the order as a confirmed supplier), or for your own stock to list under My produce.",
    },
  },
  SUPPLIER: {
    buyers: {
      title: "Buyers' stock",
      intro:
        "Extra stock buyers want to sell. Request part of it to cover a shortfall on one of your orders, or for your own stock to list under My produce.",
    },
    sellers: {
      title: "Sellers' stock",
      intro:
        "Stock sellers have ready that no buyer has taken yet. Request part of it to fill one of your orders when you can't grow enough yourself (they're added to the order as a confirmed supplier), or to build up your own stock and list it under My produce.",
    },
    suppliers: {
      title: "Supplier produce",
      intro:
        "Produce other suppliers have grown that no seller or buyer has taken yet. Request part of an offer to cover a shortfall on one of your orders, or for your own stock to list under My produce.",
    },
  },
} as const;

/**
 * The Market for every role, in one place: what buyers need (for suppliers, also sellers' orders passed on from
 * buyers; for buyers, other buyers' demands, view only), what sellers have in stock and what suppliers have grown.
 * Buyers request sellers' and suppliers' offers for a demand; sellers and suppliers for an order or their own stock. The tab is kept in `?tab=`.
 */
export function MarketTabs({
  viewer,
  initialTab,
  posts,
  supplyRequests = [],
  offers,
  offerRequests = [],
  orders = [],
  demands = [],
  myPosts = [],
  myOffers = [],
}: {
  viewer: Viewer;
  /** The viewer's own market posts and produce, shown when they turn on "Show my posts". */
  myPosts?: FeedPost[];
  myOffers?: ProduceOffer[];
  initialTab: MarketTab;
  posts: FeedPost[];
  supplyRequests?: SupplyRequest[];
  offers: ProduceOffer[];
  offerRequests?: OfferRequest[];
  orders?: SellerOrder[];
  demands?: Demand[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<MarketTab>(initialTab);
  // Off on the server render; the remembered choice is applied after mount to avoid a hydration mismatch.
  const [showMine, setShowMine] = useState(false);
  useEffect(() => setShowMine(readShowMine()), []);
  // Drafts aren't on the market, so they never show here.
  const ownOffers = useMemo(() => myOffers.filter((o) => o.status !== "DRAFT"), [myOffers]);
  const mineIds = useMemo(() => new Set([...myPosts.map((p) => p.id), ...ownOffers.map((o) => o.id)]), [myPosts, ownOffers]);
  const shownPosts = showMine ? [...myPosts, ...posts] : posts;
  const shownOffers = showMine ? [...ownOffers, ...offers] : offers;
  const buyerOffers = shownOffers.filter((o) => o.posterRole === "BUYER");
  const sellerOffers = shownOffers.filter((o) => o.posterRole === "SELLER");
  const supplierOffers = shownOffers.filter((o) => o.posterRole === "SUPPLIER");
  const copy = COPY[viewer];

  /** One poster role's offers: requestable (with only those requests listed) or view only. A render helper, not a component, so it isn't remounted. */
  function offerTab(role: OfferPosterRole, list: ProduceOffer[], c: { title: string; intro: string }) {
    const requester = viewer === "SUPPLIER" ? "SELLER" : viewer;
    return REQUESTABLE[viewer].includes(role) ? (
      <MarketView
        offers={list}
        myRequests={offerRequests.filter((r) => r.posterRole === role)}
        viewer={requester}
        requestsHref={viewer === "BUYER" ? "/dashboard/requests?tab=buying" : `/${viewer.toLowerCase()}/requests?tab=buying`}
        demands={demands}
        orders={orders}
        title={c.title}
        intro={c.intro}
        mineIds={mineIds}
      />
    ) : (
      <MarketView offers={list} viewer={requester} readOnly title={c.title} intro={c.intro} mineIds={mineIds} />
    );
  }

  function choose(next: MarketTab) {
    setTab(next);
    router.replace(next === "demands" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  function toggleMine(on: boolean) {
    setShowMine(on);
    writeShowMine(on);
  }

  return (
    <>
      <div className="flex align-items-center justify-content-end gap-2 mb-2">
        <label htmlFor="market-show-mine" className="cursor-pointer">
          Show my posts
        </label>
        <InputSwitch inputId="market-show-mine" checked={showMine} onChange={(e) => toggleMine(!!e.value)} />
      </div>
      <TabView activeIndex={MARKET_TABS.indexOf(tab)} onTabChange={(e) => choose(MARKET_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-megaphone" label="Demands & orders" count={shownPosts.filter((p) => p.status === "OPEN").length} />} />
        <TabPanel header={<TabHeader icon="pi pi-building" label={copy.buyers.title} count={buyerOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-briefcase" label={copy.sellers.title} count={sellerOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-sun" label={copy.suppliers.title} count={supplierOffers.filter(isOpen).length} />} />
      </TabView>

      {tab === "demands" && (
        <FeedView
          posts={shownPosts}
          myRequests={supplyRequests}
          viewer={viewer}
          requestsHref={viewer === "BUYER" ? "/dashboard/requests" : `/${viewer.toLowerCase()}/requests`}
          mineIds={mineIds}
        />
      )}
      {tab === "buyers" && offerTab("BUYER", buyerOffers, copy.buyers)}
      {tab === "sellers" && offerTab("SELLER", sellerOffers, copy.sellers)}
      {tab === "suppliers" && offerTab("SUPPLIER", supplierOffers, copy.suppliers)}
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
