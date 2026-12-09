"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { SelectButton } from "primereact/selectbutton";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import type { Demand, OfferRequest, Product, SellerOrder, SupplyRequest, Trader, TradeRequest } from "@/lib/types";
import { BuyingRequestsTable } from "../requests/buying-requests-table";
import { SellingRequestsTable } from "../requests/selling-requests-table";
import { OfferRequestsTable } from "../offers/market-view";
import { MY_REQUEST_TABS, type MyRequestTab, type RequestPlace } from "./request-utils";
import { marketHrefOf } from "../offers/offer-utils";
import { SellerRequestsView } from "./seller-requests-view";

type PurposeFilter = "ALL" | "ORDER" | "STOCK";
const PURPOSE_FILTER: { label: string; value: PurposeFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "For orders", value: "ORDER" },
  { label: "For my stock", value: "STOCK" },
];

/**
 * My requests: Selling and Buying, each one list of Market requests (sent, or received on your posts and offers) and
 * Manual ones (tracked with a trader, including supplies added by hand). Without `offMarket`, just Selling and Buying
 * on the market.
 */
export function MyRequestsTabs({
  basePath,
  initialTab,
  initialPlace = "market",
  supplyRequests,
  offerRequests,
  receivedRequests = [],
  receivedOfferRequests = [],
  offMarket,
}: {
  /** Requests others sent on your offers, also shown under Selling. */
  receivedOfferRequests?: OfferRequest[];
  /** Buyers: requests others sent on their demand posts, also shown under Buying. */
  receivedRequests?: SupplyRequest[];
  /** "/dashboard" (buyers), "/seller" or "/supplier". */
  basePath: "/dashboard" | "/seller" | "/supplier";
  initialTab: MyRequestTab;
  /** On market or Off market (when `offMarket` is given). */
  initialPlace?: RequestPlace;
  supplyRequests: SupplyRequest[];
  offerRequests: OfferRequest[];
  /** Off-market requests with traders, and what the forms pick from (buyers buy only for their demands). */
  offMarket?: { requests: TradeRequest[]; traders: Trader[]; products: Product[]; orders: SellerOrder[]; demands: Demand[] };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<MyRequestTab>(initialTab);
  const [purpose, setPurpose] = useState<PurposeFilter>("ALL");
  const trades = offMarket?.requests ?? [];
  const tradesOf = (d: "SELL" | "BUY") => trades.filter((r) => r.direction === d);
  const pendingOf = (rows: { status: string }[]) => rows.filter((r) => r.status === "PENDING").length;
  const buying = purpose === "ALL" ? offerRequests : offerRequests.filter((r) => r.purpose === purpose);
  // Buyers only ever request stock for their demands, so the order/stock filter means nothing to them.
  const isBuyer = basePath === "/dashboard";

  const notify = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  };
  const fail = (detail: string) => toast.current?.show({ severity: "error", summary: "Couldn't save", detail, life: 6000 });

  /** Keeps the tab in the URL, leaving out the default (Selling). An old `?place=` is dropped once you switch. */
  function go(nextTab: MyRequestTab) {
    setTab(nextTab);
    router.replace(nextTab !== "selling" ? `${pathname}?tab=${nextTab}` : pathname, { scroll: false });
  }

  const marketSelling = <SellerRequestsView requests={supplyRequests} basePath={basePath} title="Requests to sell" />;
  const marketBuying = (
    <>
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
            Requests to gain stock{" "}
            {pendingOf(offerRequests) > 0 && <Tag value={`${pendingOf(offerRequests)} awaiting review`} severity="warning" rounded className="ml-2" />}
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
        emptyMessage={offerRequests.length ? "No requests match this filter." : "No requests yet. Find stock or produce in the Market and choose “Request”."}
        link={offMarket && !isBuyer ? { orders: offMarket.orders, demands: offMarket.demands } : undefined}
        onChanged={notify}
      />
    </>
  );

  // Without off-market requests: Selling | Buying.
  if (!offMarket) {
    return (
      <>
        <Toast ref={toast} />
        <TabView activeIndex={MY_REQUEST_TABS.indexOf(tab)} onTabChange={(e) => go(MY_REQUEST_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
          <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="Selling" count={supplyRequests.length} pending={pendingOf(supplyRequests)} />} />
          <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Buying" count={offerRequests.length} pending={pendingOf(offerRequests)} />} />
        </TabView>
        {tab === "selling" ? marketSelling : marketBuying}
      </>
    );
  }

  // Selling and Buying: each one list of Market and Manual requests, with a Source filter.
  const buyingRows = [...offerRequests, ...tradesOf("BUY"), ...receivedRequests];
  const sellingRows = [...supplyRequests, ...tradesOf("SELL"), ...receivedOfferRequests];
  return (
    <>
      <Toast ref={toast} />
      <TabView activeIndex={MY_REQUEST_TABS.indexOf(tab)} onTabChange={(e) => go(MY_REQUEST_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="Selling" count={sellingRows.length} pending={pendingOf(sellingRows)} />} />
        <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Buying" count={buyingRows.length} pending={pendingOf(buyingRows)} />} />
      </TabView>

      {tab === "selling" ? (
        <SellingRequestsTable
          supplyRequests={supplyRequests}
          receivedOfferRequests={receivedOfferRequests}
          tradeRequests={offMarket.requests}
          basePath={basePath}
          offMarket={offMarket}
          initialSource={initialPlace === "off-market" ? "MANUAL" : "ALL"}
          onChanged={notify}
          onError={fail}
        />
      ) : (
        <BuyingRequestsTable
          offerRequests={buying}
          tradeRequests={offMarket.requests}
          receivedRequests={receivedRequests}
          demands={offMarket.demands}
          viewer={isBuyer ? "BUYER" : "SELLER"}
          basePath={basePath}
          offMarket={offMarket}
          link={!isBuyer ? { orders: offMarket.orders, demands: offMarket.demands } : undefined}
          initialSource={initialPlace === "off-market" ? "MANUAL" : "ALL"}
          extraActions={
            !isBuyer && (
              <SelectButton value={purpose} options={PURPOSE_FILTER} allowEmpty={false} onChange={(e) => setPurpose(e.value as PurposeFilter)} aria-label="Filter market requests by purpose" />
            )
          }
          onChanged={notify}
          onError={fail}
        />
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
