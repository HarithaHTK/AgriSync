"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { SelectButton } from "primereact/selectbutton";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import type { OfferRequest, Product, SellerOrder, SupplyRequest, Trader, TradeRequest } from "@/lib/types";
import { TradeRequestsTable } from "../trade-requests/trade-requests-table";
import { OfferRequestsTable } from "../offers/market-view";
import { MY_REQUEST_TABS, type MyRequestTab } from "./request-utils";
import { marketHrefOf } from "../offers/offer-utils";
import { SellerRequestsView } from "./seller-requests-view";

type PurposeFilter = "ALL" | "ORDER" | "STOCK";
const PURPOSE_FILTER: { label: string; value: PurposeFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "For orders", value: "ORDER" },
  { label: "For my stock", value: "STOCK" },
];

/**
 * A seller's or supplier's requests in two tabs: Selling (requests to supply buyers' demands and others' orders, sent
 * from the feed) and Buying (requests to gain stock from sellers' and suppliers' offers, for an order or their own stock).
 */
export function MyRequestsTabs({
  basePath,
  initialTab,
  supplyRequests,
  offerRequests,
  offMarket,
}: {
  /** "/dashboard" (buyers), "/seller" or "/supplier". */
  basePath: "/dashboard" | "/seller" | "/supplier";
  initialTab: MyRequestTab;
  supplyRequests: SupplyRequest[];
  offerRequests: OfferRequest[];
  /** Sellers: their off-market requests, and what the forms pick from. Left out for buyers and suppliers. */
  offMarket?: { requests: TradeRequest[]; traders: Trader[]; products: Product[]; orders: SellerOrder[] };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<MyRequestTab>(initialTab);
  const [purpose, setPurpose] = useState<PurposeFilter>("ALL");
  const trades = offMarket?.requests ?? [];
  const tradesOf = (d: "SELL" | "BUY") => trades.filter((r) => r.direction === d);
  const pendingSelling = supplyRequests.filter((r) => r.status === "PENDING").length + tradesOf("SELL").filter((r) => r.status === "PENDING").length;
  const pendingBuying = offerRequests.filter((r) => r.status === "PENDING").length + tradesOf("BUY").filter((r) => r.status === "PENDING").length;
  const buying = purpose === "ALL" ? offerRequests : offerRequests.filter((r) => r.purpose === purpose);
  // Buyers only ever request stock for their demands, so the order/stock filter means nothing to them.
  const isBuyer = basePath === "/dashboard";

  const notify = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  };
  const fail = (detail: string) => toast.current?.show({ severity: "error", summary: "Couldn't save", detail, life: 6000 });
  const offMarketTable = (direction: "SELL" | "BUY") =>
    offMarket && (
      <TradeRequestsTable
        direction={direction}
        requests={offMarket.requests}
        traders={offMarket.traders}
        products={offMarket.products}
        orders={offMarket.orders}
        onChanged={notify}
        onError={fail}
      />
    );

  function choose(next: MyRequestTab) {
    setTab(next);
    router.replace(next === "selling" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <Toast ref={toast} />
      <TabView activeIndex={MY_REQUEST_TABS.indexOf(tab)} onTabChange={(e) => choose(MY_REQUEST_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="Selling" count={supplyRequests.length + tradesOf("SELL").length} pending={pendingSelling} />} />
        <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Buying" count={offerRequests.length + tradesOf("BUY").length} pending={pendingBuying} />} />
      </TabView>

      {tab === "selling" && (
        <>
          {offMarketTable("SELL")}
          <SellerRequestsView requests={supplyRequests} basePath={basePath} title={offMarket ? "Requests to sell on the market" : "Requests to sell"} />
        </>
      )}
      {tab === "buying" && (
        <>
          {offMarketTable("BUY")}
          <p className="text-color-secondary mt-0 mb-3 line-height-3">
            {isBuyer
              ? "Stock you've asked buyers, sellers and suppliers for, for your demands. Once accepted, it's added to your supplies."
              : "Stock you've asked buyers, sellers and suppliers for: to fill one of your orders, or to build up your own stock. Once a request for your stock is accepted, list it under My stocks to sell it on."}
          </p>
          <OfferRequestsTable
            requests={buying}
            viewer={isBuyer ? "BUYER" : "SELLER"}
            className=""
            title={
              <span>
                Requests to gain stock {pendingBuying > 0 && <Tag value={`${pendingBuying} awaiting review`} severity="warning" rounded className="ml-2" />}
              </span>
            }
            actions={
              <>
                {!isBuyer && <SelectButton value={purpose} options={PURPOSE_FILTER} allowEmpty={false} onChange={(e) => setPurpose(e.value as PurposeFilter)} aria-label="Filter by purpose" />}
                <Link href={`${marketHrefOf(basePath)}?tab=stocks`}>
                  <Button type="button" label="Browse market" icon="pi pi-shop" outlined size="small" />
                </Link>
              </>
            }
            emptyMessage={
              offerRequests.length ? "No requests match this filter." : "No requests yet. Find stock or produce in the Market and choose “Request”."
            }
            onChanged={(detail) => {
              toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
              router.refresh();
            }}
          />
        </>
      )}
    </>
  );
}

/** Every request in the tab; highlighted (with a hover note) while some still await review. */
function TabHeader({ icon, label, count, pending }: { icon: string; label: string; count: number; pending: number }) {
  return (
    <span className="flex align-items-center gap-2">
      <i className={icon} />
      {label}
      <Tag
        value={String(count)}
        severity={pending > 0 ? "warning" : count > 0 ? "info" : "secondary"}
        rounded
        title={pending > 0 ? `${pending} awaiting review` : undefined}
      />
    </span>
  );
}
