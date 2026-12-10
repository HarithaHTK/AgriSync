"use client";

import { usePathname, useRouter } from "next/navigation";
import { InputSwitch } from "primereact/inputswitch";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { useEffect, useMemo, useState } from "react";
import type { Demand, FarmLand, FeedPost, LandRequest, MarketInsights, OfferMarketSection, OfferPosterRole, OfferRequest, ProduceOffer, SellerOrder, SupplyRequest } from "@/lib/types";
import { LandMarketView } from "../farm-lands/land-market-view";
import { FeedView } from "../feed/feed-view";
import { MarketProductsView } from "../market/market-products-view";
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
    stocks: {
      title: "Stocks",
      intro:
        "Stock buyers, sellers and suppliers have ready (incl. harvested crops) that no one has taken yet. Found something you need? Request part of it for one of your demands; if the poster accepts, it's added to your supplies at their price.",
    },
    produced: {
      title: "Produced",
      intro:
        "Crops suppliers are growing or produce they have, not in stock yet, that no seller or buyer has taken. Request part of it for one of your demands; if the supplier accepts, it's added to your supplies at their price.",
    },
  },
  SELLER: {
    stocks: {
      title: "Stocks",
      intro:
        "Stock buyers, other sellers and suppliers have ready (incl. harvested crops) that no one has taken yet. Request part of it to fill one of your orders (the poster is added to the order as a confirmed supplier), or to build up your own stock and list it under My stocks.",
    },
    produced: {
      title: "Produced",
      intro:
        "Crops suppliers are growing or produce they have, not in stock yet, that no seller or buyer has taken. Request part of an offer for one of your orders (the supplier is added to the order as a confirmed supplier), or for your own stock to list under My stocks.",
    },
  },
  SUPPLIER: {
    stocks: {
      title: "Stocks",
      intro:
        "Stock buyers, sellers and other suppliers have ready (incl. harvested crops) that no one has taken yet. Request part of it to fill one of your orders when you can't grow enough yourself (the poster is added to the order as a confirmed supplier), or to build up your own stock and list it under My stocks.",
    },
    produced: {
      title: "Produced",
      intro:
        "Crops other suppliers are growing or produce they have, not in stock yet, that no seller or buyer has taken. Request part of an offer to cover a shortfall on one of your orders, or for your own stock to list under My stocks.",
    },
  },
} as const;

/**
 * Which tab an offer is on comes from the backend (`section`): stock on hand, incl. a supplier's crop once it's
 * harvested into stock, or produce suppliers are still growing. Requests on offers no longer listed (closed ones) fall
 * back to the poster's role.
 */
const sectionOfRequest = (r: OfferRequest, sections: Map<string, OfferMarketSection>): OfferMarketSection =>
  (r.offerId ? sections.get(r.offerId) : undefined) ?? (r.posterRole === "SUPPLIER" ? "PRODUCED" : "STOCK");

/**
 * The Market for every role, in one place: every product's demand against the stock and produce on offer (Products,
 * the default tab), what buyers need (for suppliers, also sellers' orders passed on from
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
  insights = null,
  lands = [],
  landRequests = [],
}: {
  /** Empty land farmers listed, and the viewer's requests to grow a crop on it, for the Land for crops tab. */
  lands?: FarmLand[];
  landRequests?: LandRequest[];
  viewer: Viewer;
  /** Every product's demand, stock and what's coming, for the Products tab. Null when it couldn't be loaded. */
  insights?: MarketInsights | null;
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
  const stockOffers = shownOffers.filter((o) => o.section === "STOCK");
  const producedOffers = shownOffers.filter((o) => o.section === "PRODUCED");
  const sections = useMemo(() => new Map([...offers, ...myOffers].map((o) => [o.id, o.section] as const)), [offers, myOffers]);
  const copy = COPY[viewer];
  const needSupply = (insights?.products ?? []).filter((p) => p.status === "SHORT" || p.status === "COVERED_LATER").length;

  /** One section's offers: requestable (with only that section's requests listed) or view only. A render helper, not a component, so it isn't remounted. */
  function offerTab(section: OfferMarketSection, list: ProduceOffer[], c: { title: string; intro: string }) {
    const requester = viewer === "SUPPLIER" ? "SELLER" : viewer;
    return list.every((o) => REQUESTABLE[viewer].includes(o.posterRole)) ? (
      <MarketView
        offers={list}
        myRequests={offerRequests.filter((r) => sectionOfRequest(r, sections) === section)}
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
    router.replace(next === MARKET_TABS[0] ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  function toggleMine(on: boolean) {
    setShowMine(on);
    writeShowMine(on);
  }

  return (
    <>
      {/* Products are market totals and land has no own posts mixed in, so "Show my posts" doesn't apply there. */}
      {tab !== "products" && tab !== "land" && (
        <div className="flex align-items-center justify-content-end gap-2 mb-2">
          <label htmlFor="market-show-mine" className="cursor-pointer">
            Show my posts
          </label>
          <InputSwitch inputId="market-show-mine" checked={showMine} onChange={(e) => toggleMine(!!e.value)} />
        </div>
      )}
      <TabView activeIndex={MARKET_TABS.indexOf(tab)} onTabChange={(e) => choose(MARKET_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-chart-bar" label="Products" count={needSupply} />} />
        <TabPanel header={<TabHeader icon="pi pi-megaphone" label="Demands & orders" count={shownPosts.filter((p) => p.status === "OPEN").length} />} />
        <TabPanel header={<TabHeader icon="pi pi-box" label={copy.stocks.title} count={stockOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-sun" label={copy.produced.title} count={producedOffers.filter(isOpen).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-map" label="Land for crops" count={lands.length} />} />
      </TabView>

      {tab === "products" && <MarketProductsView insights={insights} viewer={viewer} onOpenTab={choose} />}
      {tab === "demands" && (
        <FeedView
          posts={shownPosts}
          myRequests={supplyRequests}
          viewer={viewer}
          requestsHref={viewer === "BUYER" ? "/dashboard/requests" : `/${viewer.toLowerCase()}/requests`}
          mineIds={mineIds}
        />
      )}
      {tab === "stocks" && offerTab("STOCK", stockOffers, copy.stocks)}
      {tab === "produced" && offerTab("PRODUCED", producedOffers, copy.produced)}
      {tab === "land" && (
        <LandMarketView
          lands={lands}
          myRequests={landRequests}
          viewer={viewer}
          demands={demands}
          requestsHref={viewer === "BUYER" ? "/dashboard/requests?tab=buying" : `/${viewer.toLowerCase()}/requests?tab=buying`}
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
