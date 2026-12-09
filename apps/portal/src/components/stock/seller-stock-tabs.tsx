"use client";

import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type ReactNode, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Product, SellerIncoming, SellerOrder, StockLot, Trader, TraderPortalPath, WasteRecord } from "@/lib/types";
import { TradeRequestDialog } from "../trade-requests/trade-request-dialog";
import { AddStockDialog } from "./add-stock-dialog";
import { formatQty } from "../supply-demand/demand-utils";
import { DiscardDialog, InspectionDialog, SellLotDialog, WasteDialog } from "./lot-dialogs";
import { LotsTable } from "./lots-table";
import { SellerIncomingPanel } from "./seller-incoming-panel";
import { isOutgoing, isReleased, SellerOutgoingPanel } from "./seller-outgoing-panel";
import { SELLER_STOCK_TABS, type SellerStockTab } from "./stock-utils";
import { WastePanel } from "./waste-panel";

type Modal = { kind: "inspect" | "discard" | "sell" | "waste"; lot: StockLot } | { kind: "add" } | { kind: "request" } | null;

/**
 * A seller's My stocks: In stock (lots, i.e. batches, with their quality checks), Incoming (purchases and order pieces
 * not received yet), Outgoing (every order not delivered yet, and what covers it), Released (delivered orders and the
 * batches they went out with), Waste and On market.
 */
export function SellerStockTabs({
  initialTab,
  lots,
  incoming,
  orders,
  waste,
  market,
  offerCount,
  pendingOfferRequests,
  basePath = "/seller",
  products = [],
  traders = [],
}: {
  /** For Add stock and its buying request. */
  products?: Product[];
  traders?: Trader[];
  initialTab: SellerStockTab;
  lots: StockLot[];
  incoming: SellerIncoming[];
  /** All the seller's orders: open ones are Outgoing, delivered ones Released. */
  orders: SellerOrder[];
  waste: WasteRecord[];
  /** The existing offers view, rendered on the server page. */
  market: ReactNode;
  offerCount: number;
  pendingOfferRequests: number;
  /** The portal the links point into. */
  basePath?: TraderPortalPath;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<SellerStockTab>(initialTab);
  const [modal, setModal] = useState<Modal>(null);
  const needsAttention = lots.filter((l) => l.state === "AWAITING_INSPECTION" || l.state === "EXPIRED").length;
  const outgoingCount = orders.filter(isOutgoing).length;
  const uncovered = orders.filter((o) => isOutgoing(o) && o.unassigned > 0).length;
  const releasedCount = orders.filter(isReleased).length;

  function choose(next: SellerStockTab) {
    setTab(next);
    router.replace(next === SELLER_STOCK_TABS[0] ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  function done(detail: string) {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  }

  function failed(detail: string) {
    toast.current?.show({ severity: "error", summary: "Couldn't save", detail, life: 6000 });
  }

  return (
    <>
      <Toast ref={toast} />
      <div className="flex justify-content-end mb-2">
        <Button type="button" label="Add stock" icon="pi pi-plus" onClick={() => setModal({ kind: "add" })} />
      </div>
      <TabView activeIndex={SELLER_STOCK_TABS.indexOf(tab)} onTabChange={(e) => choose(SELLER_STOCK_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-box" label="In stock" count={lots.length} attention={needsAttention} attentionHint="awaiting a check or past best-before" />} />
        <TabPanel header={<TabHeader icon="pi pi-truck" label="Incoming" count={incoming.length} />} />
        <TabPanel header={<TabHeader icon="pi pi-send" label="Outgoing" count={outgoingCount} attention={uncovered} attentionHint="not fully covered yet" />} />
        <TabPanel header={<TabHeader icon="pi pi-list-check" label="Released" count={releasedCount} />} />
        <TabPanel header={<TabHeader icon="pi pi-trash" label="Waste" count={waste.length} />} />
        <TabPanel header={<TabHeader icon="pi pi-tags" label="On market" count={offerCount} attention={pendingOfferRequests} attentionHint="requests awaiting you" />} />
      </TabView>

      {tab === "in-stock" && (
        <>
          <p className="text-color-secondary mt-0 mb-3 line-height-3">
            Everything you receive into stock is a lot (batch) with its own code. Print the label and mark the stock with it. Record the quality
            check (quality and best-before) so the lot can be assigned to your orders. Sell from any checked lot on the market, or move all or part
            of a lot to waste.
          </p>
          <LotsTable
            lots={lots}
            title="Lots in stock"
            emptyMessage="Nothing in stock. Receive purchases and order pieces from the Incoming tab."
            onInspect={(lot) => setModal({ kind: "inspect", lot })}
            onDiscard={(lot) => setModal({ kind: "discard", lot })}
            onSell={(lot) => setModal({ kind: "sell", lot })}
            onCopied={(code) => toast.current?.show({ severity: "info", summary: "Copied", detail: code, life: 2500 })}
          />
        </>
      )}
      {tab === "incoming" && (
        <SellerIncomingPanel
          basePath={basePath}
          incoming={incoming}
          onReceived={async (result, item) => {
            if (!result.lotCode) return done(`Received ${item.product} from ${item.supplierName}. It goes to the buyer with the order.`);
            const assigned = result.assigned > 0 ? ` ${formatQty(result.assigned)} ${item.unit} of it is assigned to the order (Outgoing).` : "";
            done(
              item.kind === "PRODUCE"
                ? `Harvested ${item.product} into stock as ${result.lotCode}. Record its quality check now.`
                : `Received ${item.product} into stock as ${result.lotCode}.${assigned} Record its quality check now.`,
            );
            // Straight to the quality check of the new lot.
            const lot = await apiRequest<StockLot>("GET", `/api/stock/lots/by-code/${encodeURIComponent(result.lotCode)}`);
            if (lot.ok) setModal({ kind: "inspect", lot: lot.data });
          }}
        />
      )}
      {tab === "outgoing" && <SellerOutgoingPanel basePath={basePath} orders={orders} state="OUTGOING" onChanged={done} onError={failed} />}
      {tab === "released" && <SellerOutgoingPanel basePath={basePath} orders={orders} state="RELEASED" onChanged={done} onError={failed} />}
      {tab === "waste" && <WastePanel records={waste} />}
      {tab === "market" && market}

      {modal?.kind === "add" && (
        <AddStockDialog
          products={products}
          traders={traders}
          supplierNames={[...new Set(lots.map((l) => l.supplierName).filter((n) => n !== "Added by hand"))].sort((a, b) => a.localeCompare(b))}
          buckets={["IN_STOCK", "INCOMING", "WASTE"]}
          incoming="request"
          onIncomingRequest={() => setModal({ kind: "request" })}
          onClose={() => setModal(null)}
          onSaved={(lot, bucket, sell) => {
            choose(bucket === "WASTE" ? "waste" : "in-stock");
            if (sell) {
              setModal({ kind: "sell", lot });
              toast.current?.show({ severity: "success", summary: "Added", detail: `Added ${lot.product} as ${lot.code}. Now choose how much to sell.`, life: 5000 });
              return;
            }
            setModal(null);
            done(
              bucket === "WASTE"
                ? `Recorded ${lot.quantity} ${lot.unit} of ${lot.product} as waste (${lot.code}).`
                : `Added ${lot.quantity} ${lot.unit} of ${lot.product} as ${lot.code}.${lot.quality ? "" : " Record its quality check before assigning or selling it."}`,
            );
          }}
        />
      )}
      {modal?.kind === "request" && (
        <TradeRequestDialog
          direction="BUY"
          traders={traders}
          products={products}
          orders={orders}
          onClose={() => setModal(null)}
          onSaved={(r) => {
            setModal(null);
            done(`Asked ${r.trader.name} for ${formatQty(r.quantity)} ${r.unit} of ${r.product}. It shows in My requests; once accepted it's under Incoming.`);
          }}
        />
      )}
      {modal?.kind === "inspect" && (
        <InspectionDialog
          lot={modal.lot}
          onClose={() => setModal(null)}
          onSaved={(lot) => {
            setModal(null);
            done(`Quality check saved for ${lot.code}.`);
          }}
        />
      )}
      {modal?.kind === "sell" && (
        <SellLotDialog
          lot={modal.lot}
          onClose={() => setModal(null)}
          onSaved={(lot) => {
            setModal(null);
            done(`Posted ${lot.product} from ${lot.code} to the market. Manage it under On market.`);
          }}
        />
      )}
      {modal?.kind === "waste" && (
        <WasteDialog
          lot={modal.lot}
          onClose={() => setModal(null)}
          onSaved={(lot) => {
            setModal(null);
            done(`Moved ${lot.code} to waste. It's recorded under the Waste tab.`);
          }}
        />
      )}
      {modal?.kind === "discard" && (
        <DiscardDialog
          lot={modal.lot}
          onClose={() => setModal(null)}
          onSaved={(lot) => {
            const moved = modal.lot.remaining - lot.remaining;
            setModal(null);
            done(`Moved ${formatQty(Math.round(moved * 1000) / 1000)} ${lot.unit} of ${lot.product} from ${lot.code} to waste. It's recorded under the Waste tab.`);
          }}
        />
      )}
    </>
  );
}

function TabHeader({ icon, label, count, attention = 0, attentionHint }: { icon: string; label: string; count?: number; attention?: number; attentionHint?: string }) {
  return (
    <span className="flex align-items-center gap-2">
      <i className={icon} />
      {label}
      {count !== undefined && (
        <Tag
          value={String(count)}
          severity={attention > 0 ? "warning" : count > 0 ? "info" : "secondary"}
          rounded
          title={attention > 0 ? `${attention} ${attentionHint}` : undefined}
        />
      )}
    </span>
  );
}
