"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { SelectButton } from "primereact/selectbutton";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { buyingRow, sellingRow } from "@/lib/trade-transfer";
import type { OfferRequest, SupplyRequest } from "@/lib/types";
import { DealsTransfer } from "../trade-transfer";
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
}: {
  /** "/dashboard" (buyers), "/seller" or "/supplier". */
  basePath: "/dashboard" | "/seller" | "/supplier";
  initialTab: MyRequestTab;
  supplyRequests: SupplyRequest[];
  offerRequests: OfferRequest[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<MyRequestTab>(initialTab);
  const [purpose, setPurpose] = useState<PurposeFilter>("ALL");
  const pendingSelling = supplyRequests.filter((r) => r.status === "PENDING").length;
  const pendingBuying = offerRequests.filter((r) => r.status === "PENDING").length;
  const buying = purpose === "ALL" ? offerRequests : offerRequests.filter((r) => r.purpose === purpose);
  // Buyers only ever request stock for their demands, so the order/stock filter means nothing to them.
  const isBuyer = basePath === "/dashboard";

  function choose(next: MyRequestTab) {
    setTab(next);
    router.replace(next === "selling" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <Toast ref={toast} />
      <div className="flex justify-content-end gap-2 mb-2">
        <DealsTransfer
          kind="requests"
          title={tab === "selling" ? "Requests to sell" : "Requests to buy"}
          rows={tab === "selling" ? supplyRequests.map(sellingRow) : offerRequests.map(buyingRow("buying"))}
        />
      </div>
      <TabView activeIndex={MY_REQUEST_TABS.indexOf(tab)} onTabChange={(e) => choose(MY_REQUEST_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="Selling" count={supplyRequests.length} pending={pendingSelling} />} />
        <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Buying" count={offerRequests.length} pending={pendingBuying} />} />
      </TabView>

      {tab === "selling" && <SellerRequestsView requests={supplyRequests} basePath={basePath} title="Requests to sell" />}
      {tab === "buying" && (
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
                Requests to gain stock {pendingBuying > 0 && <Tag value={`${pendingBuying} awaiting review`} severity="warning" rounded className="ml-2" />}
              </span>
            }
            actions={
              <>
                {!isBuyer && <SelectButton value={purpose} options={PURPOSE_FILTER} allowEmpty={false} onChange={(e) => setPurpose(e.value as PurposeFilter)} aria-label="Filter by purpose" />}
                <Link href={`${marketHrefOf(basePath)}?tab=${isBuyer ? "buyers" : "sellers"}`}>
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
