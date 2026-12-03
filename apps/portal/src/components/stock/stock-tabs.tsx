"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type ReactNode, useRef, useState } from "react";
import type { IncomingSupply, Product, ProductCategory, StockAllocation, StockInsight, StockLot } from "@/lib/types";
import { AllocatePanel } from "./allocate-panel";
import { HistoryPanel } from "./history-panel";
import { IncomingPanel } from "./incoming-panel";
import { DiscardDialog, InspectionDialog } from "./lot-dialogs";
import { LotsTable } from "./lots-table";
import { ReleasedPanel } from "./released-panel";
import { STOCK_TABS, type StockTab } from "./stock-utils";

const HINTS: Record<StockTab, string> = {
  allocate: "",
  released: "",
  "in-stock":
    "Each delivered supply is a lot with its own code. Print the label and mark the stock with it. Record the quality check (quality and best-before) so the lot can be allocated.",
  incoming: "",
  history: "",
  market: "",
};

type Modal = { kind: "inspect" | "discard"; lot: StockLot } | null;

/**
 * The buyer's My stocks: Allocate (cover a need from stock, smallest batch first), Released (every release and its
 * release plan), In stock (lots and their quality
 * records), Incoming (pending and agreed supplies), History (how stock behaved) and On market (produce for sale).
 */
export function StockTabs({
  initialTab,
  lots,
  history,
  releases,
  incoming,
  insights,
  products,
  categories,
  market,
  offerCount,
  pendingOfferRequests,
}: {
  initialTab: StockTab;
  lots: StockLot[];
  history: StockLot[];
  releases: StockAllocation[];
  incoming: IncomingSupply[];
  insights: StockInsight[];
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
      <TabView activeIndex={STOCK_TABS.indexOf(tab)} onTabChange={(e) => choose(STOCK_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-sign-out" label="Allocate" />} />
        <TabPanel header={<TabHeader icon="pi pi-list-check" label="Released" count={releases.filter((r) => !r.cancelledAt).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-box" label="In stock" count={lots.length} attention={needsAttention} attentionHint="awaiting a check or past best-before" />} />
        <TabPanel header={<TabHeader icon="pi pi-truck" label="Incoming" count={incoming.length} />} />
        <TabPanel header={<TabHeader icon="pi pi-history" label="History" count={history.length} />} />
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
          onCopied={(code) => toast.current?.show({ severity: "info", summary: "Copied", detail: code, life: 2500 })}
        />
      )}
      {tab === "incoming" && <IncomingPanel incoming={incoming} />}
      {tab === "history" && <HistoryPanel insights={insights} lots={history} />}
      {tab === "market" && market}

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
      {modal?.kind === "discard" && (
        <DiscardDialog
          lot={modal.lot}
          onClose={() => setModal(null)}
          onSaved={(lot) => {
            setModal(null);
            done(`Discarded from ${lot.code}.`);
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
