"use client";

import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type ReactNode, useRef, useState } from "react";
import type { Demand, IncomingSupply, Product, ProductCategory, StockAllocation, StockLot, Trader, WasteRecord } from "@/lib/types";
import { SupplyDialog } from "../supply-demand/supply-dialog";
import { AddStockDialog } from "./add-stock-dialog";
import { AllocatePanel } from "./allocate-panel";
import { ExtraPanel } from "./extra-panel";
import { IncomingPanel } from "./incoming-panel";
import { DiscardDialog, InspectionDialog, SellLotDialog, WasteDialog } from "./lot-dialogs";
import { LotsTable } from "./lots-table";
import { ReleasedPanel } from "./released-panel";
import { STOCK_TABS, type StockTab } from "./stock-utils";
import { WastePanel } from "./waste-panel";

const HINTS: Record<StockTab, string> = {
  allocate: "",
  released: "",
  "in-stock":
    "Each delivered supply is a lot with its own code. Print the label and mark the stock with it. Record the quality check (quality, best-before and, optionally, the day it becomes extra) so the lot can be allocated. Sell stock on the market from any checked lot, or move all or part of a lot to waste (bin icon).",
  extra: "",
  incoming: "",
  waste: "",
  market: "",
};

type Modal = { kind: "inspect" | "discard" | "sell" | "waste"; lot: StockLot } | { kind: "add" } | { kind: "supply"; demand: Demand } | null;

/**
 * The buyer's My stocks: Allocate (cover a need from stock, earliest best-before first), Released (every release and its
 * release plan), In stock (lots and their quality records), Extra (sell extra stock, move what's past best-before to
 * waste), Incoming (pending and agreed supplies), Waste (waste records) and On market
 * (everything for sale, including what was posted from stock: requests, edits, take back).
 */
export function StockTabs({
  initialTab,
  lots,
  releases,
  incoming,
  waste,
  products,
  categories,
  market,
  offerCount,
  pendingOfferRequests,
  demands = [],
  traders = [],
}: {
  /** For adding stock that's still on its way (a supply on one of these demands). */
  demands?: Demand[];
  traders?: Trader[];
  initialTab: StockTab;
  lots: StockLot[];
  releases: StockAllocation[];
  incoming: IncomingSupply[];
  waste: WasteRecord[];
  products: Product[];
  categories: ProductCategory[];
  /** The existing offers view, rendered on the server page. */
  market: ReactNode;
  offerCount: number;
  pendingOfferRequests: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<StockTab>(initialTab);
  const [modal, setModal] = useState<Modal>(null);
  /** The release just made, shown expanded on the Released tab. */
  const [openRelease, setOpenRelease] = useState<string | null>(null);
  const needsAttention = lots.filter((l) => l.state === "AWAITING_INSPECTION" || l.state === "EXPIRED").length;
  const expired = lots.filter((l) => l.state === "EXPIRED").length;
  const extraCount = lots.filter((l) => l.state === "EXTRA").length + expired;

  function choose(next: StockTab) {
    setTab(next);
    router.replace(next === "allocate" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  function done(detail: string) {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  }

  return (
    <>
      <Toast ref={toast} />
      <div className="flex justify-content-end mb-2">
        <Button type="button" label="Add stock" icon="pi pi-plus" onClick={() => setModal({ kind: "add" })} />
      </div>
      <TabView activeIndex={STOCK_TABS.indexOf(tab)} onTabChange={(e) => choose(STOCK_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-sign-out" label="Allocate" />} />
        <TabPanel header={<TabHeader icon="pi pi-list-check" label="Released" count={releases.filter((r) => !r.cancelledAt).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-box" label="In stock" count={lots.length} attention={needsAttention} attentionHint="awaiting a check or past best-before" />} />
        <TabPanel header={<TabHeader icon="pi pi-star" label="Extra" count={extraCount} attention={expired} attentionHint="past best-before" />} />
        <TabPanel header={<TabHeader icon="pi pi-truck" label="Incoming" count={incoming.length} />} />
        <TabPanel header={<TabHeader icon="pi pi-trash" label="Waste" count={waste.length} />} />
        <TabPanel header={<TabHeader icon="pi pi-tags" label="On market" count={offerCount} attention={pendingOfferRequests} attentionHint="requests awaiting you" />} />
      </TabView>

      {HINTS[tab] && <p className="text-color-secondary mt-0 mb-3 line-height-3">{HINTS[tab]}</p>}

      {tab === "allocate" && (
        <AllocatePanel
          products={products}
          categories={categories}
          lots={lots}
          onNotify={(r) => {
            toast.current?.show({ severity: r.severity, summary: r.summary, detail: r.detail, life: 7000 });
            router.refresh();
          }}
          onReleased={(detail, allocationId) => {
            setOpenRelease(allocationId);
            choose("released");
            done(detail);
          }}
        />
      )}
      {tab === "released" && <ReleasedPanel key={openRelease ?? "none"} releases={releases} openId={openRelease} onCancelled={done} />}
      {tab === "in-stock" && (
        <LotsTable
          lots={lots}
          title="Lots in stock"
          emptyMessage="Nothing in stock. Supplies marked Supplied under Supply & demand show up here."
          onInspect={(lot) => setModal({ kind: "inspect", lot })}
          onDiscard={(lot) => setModal({ kind: "discard", lot })}
          onSell={(lot) => setModal({ kind: "sell", lot })}
          onCopied={(code) => toast.current?.show({ severity: "info", summary: "Copied", detail: code, life: 2500 })}
        />
      )}
      {tab === "extra" && (
        <ExtraPanel
          lots={lots}
          onSell={(lot) => setModal({ kind: "sell", lot })}
          onWaste={(lot) => setModal({ kind: "waste", lot })}
        />
      )}
      {tab === "incoming" && <IncomingPanel incoming={incoming} />}
      {tab === "waste" && <WastePanel records={waste} />}
      {tab === "market" && market}

      {modal?.kind === "add" && (
        <AddStockDialog
          products={products}
          demands={demands}
          traders={traders}
          supplierNames={[...new Set(lots.map((l) => l.supplierName).filter((n) => n !== "Added by hand"))].sort((a, b) => a.localeCompare(b))}
          onClose={() => setModal(null)}
          onIncoming={(demand) => setModal({ kind: "supply", demand })}
          onSaved={(lot, bucket, sell) => {
            choose(bucket === "EXTRA" ? "extra" : bucket === "WASTE" ? "waste" : "in-stock");
            if (sell) {
              setModal({ kind: "sell", lot });
              toast.current?.show({ severity: "success", summary: "Added", detail: `Added ${lot.product} as ${lot.code}. Now choose how much to sell.`, life: 5000 });
              return;
            }
            setModal(null);
            done(
              bucket === "WASTE"
                ? `Recorded ${lot.quantity} ${lot.unit} of ${lot.product} as waste (${lot.code}).`
                : `Added ${lot.quantity} ${lot.unit} of ${lot.product} as ${lot.code}.${lot.quality ? "" : " Record its quality check before allocating or selling it."}`,
            );
          }}
        />
      )}
      {modal?.kind === "supply" && (
        <SupplyDialog
          demand={modal.demand}
          supplierNames={[]}
          traders={traders}
          onClose={() => setModal(null)}
          onSaved={(s) => {
            setModal(null);
            choose("incoming");
            done(`Added ${s.quantity} ${s.unit} of ${s.product} from ${s.supplierName} as an incoming supply. It's also a Manual buying request.`);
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
            done(`Moved ${Math.round(moved * 1000) / 1000} ${lot.unit} of ${lot.product} from ${lot.code} to waste. It's recorded under the Waste tab.`);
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
