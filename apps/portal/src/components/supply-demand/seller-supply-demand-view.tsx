"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import {
  type Demand,
  type FeedPost,
  formatLkr,
  type OfferRequest,
  type Product,
  type SellerOrder,
  type Supply,
  type SupplyRequest,
  type Trader,
  type TradeRequest,
  type TraderPortalPath,
} from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { AssignStockDialog } from "../orders/assign-stock-dialog";
import { isOrderEditable } from "../orders/order-utils";
import { PieceDialog } from "../orders/piece-dialog";
import { SectionCard } from "../section-card";
import { TradeRequestDialog } from "../trade-requests/trade-request-dialog";
import { DemandDialog } from "./demand-dialog";
import { formatDue, formatQty, SUPPLY_STATUS_LABELS, SUPPLY_STATUS_SEVERITY } from "./demand-utils";
import { MarkSuppliedDialog } from "./mark-supplied-dialog";
import { Progress } from "./progress";
import { PublishPostDialog } from "./publish-post-dialog";
import { RequestTable } from "./request-table";
import { ReviewRequestDialog } from "./review-request-dialog";
import { SELLER_SD_TABS, type SellerSdTab } from "./seller-sd-utils";
import { SupplyDialog } from "./supply-dialog";


/** One demand: an order (market or off-market) or one of the seller's stock demands, with what covers it. */
type Row = {
  key: string;
  kind: "ORDER" | "STOCK";
  order?: SellerOrder;
  demand?: Demand;
  product: string;
  unit: string;
  quantity: number;
  when: string;
  /** For sorting: due day (orders) or period start (stock demands). */
  sortDay: string;
  supplied: number;
  agreed: number;
  pending: number;
  notCovered: number;
  open: boolean;
};

type Modal =
  | { kind: "demand"; demand?: Demand }
  | { kind: "deleteDemand"; demand: Demand }
  | { kind: "supply"; demand: Demand; supply?: Supply }
  | { kind: "deleteSupply"; supply: Supply }
  | { kind: "markSupplied"; supply: Supply }
  | { kind: "publish"; demand: Demand }
  | { kind: "unpublish"; post: FeedPost; demand: Demand }
  | { kind: "piece"; order: SellerOrder }
  | { kind: "assign"; order: SellerOrder }
  | { kind: "buy"; preset: { orderId: string } | { demandId: string; portionId?: string | null } }
  | { kind: "review"; request: SupplyRequest; demand: Demand; mode: "accept" | "reject" }
  | null;

const isOpenOrder = (o: SellerOrder) => o.status === "IN_PROGRESS" || o.status === "READY";

/**
 * A seller's supply & demand. Demands are their orders (an accepted selling request on the market or off it) and their
 * own stock demands. Supplies are what fills them: supplier pieces and stock from lots for orders, supplies for stock
 * demands, and buying requests (market and off-market) still waiting for an answer.
 */
export function SellerSupplyDemandView({
  initialTab,
  orders,
  demands,
  supplies,
  posts,
  supplyRequests,
  offerRequests,
  tradeRequests,
  traders,
  products,
  sellerName,
  basePath = "/seller",
}: {
  initialTab: SellerSdTab;
  orders: SellerOrder[];
  demands: Demand[];
  supplies: Supply[];
  /** Your market posts (stock demands and orders). */
  posts: FeedPost[];
  /** Suppliers' requests on your market posts. */
  supplyRequests: SupplyRequest[];
  /** Your requests on market offers. */
  offerRequests: OfferRequest[];
  tradeRequests: TradeRequest[];
  traders: Trader[];
  products: Product[];
  sellerName: string;
  /** The portal the links point into. */
  basePath?: TraderPortalPath;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState<SellerSdTab>(initialTab);
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<"OPEN" | "ALL">("OPEN");
  const [modal, setModal] = useState<Modal>(null);
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const [busy, setBusy] = useState<string | null>(null);

  const suppliesOf = (d: Demand) => supplies.filter((s) => s.demandId === d.id);
  const pendingBuysForOrder = (id: string) => [
    ...offerRequests.filter((r) => r.status === "PENDING" && r.orderId === id).map((r) => ({ id: r.id, who: `${r.poster.firstName} ${r.poster.lastName}`, quantity: r.quantity, where: "Market" })),
    ...tradeRequests.filter((r) => r.status === "PENDING" && r.direction === "BUY" && r.targetOrderId === id).map((r) => ({ id: r.id, who: r.trader.name, quantity: r.quantity, where: "Off-market" })),
  ];
  const pendingBuysForDemand = (id: string) => [
    ...offerRequests.filter((r) => r.status === "PENDING" && r.demandId === id).map((r) => ({ id: r.id, who: `${r.poster.firstName} ${r.poster.lastName}`, quantity: r.quantity, where: "Market" })),
    ...tradeRequests.filter((r) => r.status === "PENDING" && r.direction === "BUY" && r.demandId === id).map((r) => ({ id: r.id, who: r.trader.name, quantity: r.quantity, where: "Off-market" })),
  ];
  const postOf = (d: Demand) => posts.find((p) => p.demandId === d.id) ?? null;

  const rows: Row[] = useMemo(() => {
    const orderRows: Row[] = orders
      .filter((o) => o.status !== "CANCELLED")
      .map((o) => {
        const pending = pendingBuysForOrder(o.id).reduce((n, r) => n + r.quantity, 0);
        return {
          key: `o:${o.id}`,
          kind: "ORDER" as const,
          order: o,
          product: o.product,
          unit: o.unit,
          quantity: o.quantity,
          when: `Deliver ${formatDue(o.date, true)}`,
          sortDay: o.date,
          supplied: o.received,
          agreed: Math.max(0, o.assigned - o.received),
          pending,
          notCovered: o.unassigned,
          open: isOpenOrder(o),
        };
      });
    const stockRows: Row[] = demands.map((d) => ({
      key: `d:${d.id}`,
      kind: "STOCK" as const,
      demand: d,
      product: d.product,
      unit: d.unit,
      quantity: d.quantity,
      when: `${d.period.charAt(0)}${d.period.slice(1).toLowerCase()} · ${formatDue(d.periodStart)} – ${formatDue(d.periodEnd, true)}`,
      sortDay: d.periodStart,
      supplied: d.supplied,
      agreed: d.agreed,
      pending: d.pending,
      notCovered: Math.max(0, d.quantity - d.committed),
      open: d.supplied < d.quantity,
    }));
    return [...orderRows, ...stockRows].sort((a, b) => a.sortDay.localeCompare(b.sortDay));
  }, [orders, demands, offerRequests, tradeRequests]);

  const visible = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    const who = r.order?.buyerName ?? "";
    return (show === "ALL" || r.open) && (!q || r.product.toLowerCase().includes(q) || who.toLowerCase().includes(q));
  });
  const paging = usePagination(visible.length, `${search}|${show}|${tab}`);
  const stockDemandsWithRequests = demands.filter((d) => supplyRequests.some((r) => r.demandId === d.id));
  const requestsByDemand = useMemo(() => {
    const m = new Map<string, SupplyRequest[]>();
    for (const r of supplyRequests) if (r.demandId) m.set(r.demandId, [...(m.get(r.demandId) ?? []), r]);
    return m;
  }, [supplyRequests]);
  const orderRequests = supplyRequests.filter((r) => r.targetOrderId && r.status === "PENDING");
  const pendingReviews = supplyRequests.filter((r) => r.status === "PENDING").length;

  function choose(next: SellerSdTab) {
    setTab(next);
    router.replace(next === "demand" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }
  function done(detail: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
    router.refresh();
  }
  function fail(detail: string) {
    toast.current?.show({ severity: "error", summary: "Couldn't save", detail, life: 6000 });
  }
  async function setSupplyStatus(s: Supply, status: "AGREED" | "CANCELLED" | "PENDING") {
    setBusy(s.id);
    const result = await apiRequest("PATCH", `/api/supplies/${s.id}/status`, { status });
    setBusy(null);
    if (!result.ok) return fail(result.errors.join(" "));
    done(`${s.supplierName}'s supply is now ${SUPPLY_STATUS_LABELS[status].toLowerCase()}.`);
  }

  const kindTags = (r: Row) => (
    <span className="flex gap-1 flex-wrap">
      <Tag value={r.kind === "ORDER" ? "Order" : "Stock"} severity={r.kind === "ORDER" ? "info" : "warning"} rounded className="text-xs" />
      {r.order && <Tag value={r.order.source === "MANUAL" ? "Off-market" : "Market"} severity="secondary" rounded className="text-xs" />}
    </span>
  );
  const productCell = (r: Row) => (
    <span className="flex flex-column gap-1">
      {r.order ? (
        <Link href={`${basePath}/orders/${r.order.id}`} className="font-medium no-underline">
          {r.product} for {r.order.buyerName}
        </Link>
      ) : (
        <span className="font-medium">{r.product}</span>
      )}
      <small className="text-color-secondary">{r.when}</small>
    </span>
  );

  return (
    <>
      <Toast ref={toast} />
      <TabView activeIndex={SELLER_SD_TABS.indexOf(tab)} onTabChange={(e) => choose(SELLER_SD_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-list" label="Demand" count={rows.filter((r) => r.open).length} />} />
        <TabPanel header={<TabHeader icon="pi pi-truck" label="Supply" count={rows.filter((r) => r.open && r.notCovered > 0).length} attention />} />
        <TabPanel header={<TabHeader icon="pi pi-inbox" label="Requests" count={pendingReviews} attention />} />
      </TabView>

      {tab !== "requests" && (
        <div className="flex flex-wrap gap-2 mb-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products or buyers" aria-label="Search" className="w-full" />
          </IconField>
          <Dropdown
            value={show}
            options={[
              { label: "Still to fill", value: "OPEN" },
              { label: "All demands", value: "ALL" },
            ]}
            onChange={(e) => setShow(e.value)}
            aria-label="Show"
            style={{ minWidth: "11rem" }}
          />
        </div>
      )}

      {tab === "demand" && (
        <SectionCard
          title="What you need to supply"
          actions={
            <>
              <Link href={`${basePath}/orders`}>
                <Button type="button" label="Orders" icon="pi pi-box" outlined size="small" />
              </Link>
              <Button type="button" label="New stock demand" icon="pi pi-plus" size="small" onClick={() => setModal({ kind: "demand" })} />
            </>
          }
          flush
        >
          <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
            Your orders are demands: every selling request accepted on the market or off it. Add stock demands for what you want in stock
            yourself. Fill them under Supply, or with buying requests in My requests.
          </p>
          <DataTable value={visible} dataKey="key" className="app-table mt-2" emptyMessage="Nothing to fill. Accepted selling requests and your stock demands show here." {...paging}>
            <Column header="Kind" body={kindTags} />
            <Column header="Demand" body={productCell} />
            <Column header="Quantity" body={(r: Row) => <strong className="white-space-nowrap">{`${formatQty(r.quantity)} ${r.unit}`}</strong>} />
            <Column header="Covered" body={(r: Row) => <Progress d={r} />} />
            <Column
              header="Not covered"
              body={(r: Row) => (r.notCovered > 0 ? <span className="text-orange-500 font-medium">{`${formatQty(r.notCovered)} ${r.unit}`}</span> : <span className="text-color-secondary">None</span>)}
            />
            <Column
              header={<span className="p-hidden-accessible">Actions</span>}
              align="right"
              body={(r: Row) =>
                r.demand ? (
                  <span className="flex justify-content-end gap-1">
                    <Button type="button" icon="pi pi-pencil" text rounded aria-label="Edit" onClick={() => setModal({ kind: "demand", demand: r.demand })} />
                    <Button type="button" icon="pi pi-trash" text rounded severity="danger" aria-label="Delete" onClick={() => setModal({ kind: "deleteDemand", demand: r.demand! })} />
                  </span>
                ) : (
                  <Link href={`${basePath}/orders/${r.order!.id}`}>
                    <Button type="button" label="Open" icon="pi pi-arrow-right" iconPos="right" text size="small" />
                  </Link>
                )
              }
            />
          </DataTable>
        </SectionCard>
      )}

      {tab === "supply" && (
        <SectionCard title="What fills them" flush>
          <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
            Expand a demand to see its supplies. Orders fill with supplier pieces and stock from your lots; stock demands with supplies, which
            go into your stock when received. Buying requests still waiting for an answer show as pending.
          </p>
          <DataTable
            value={visible}
            dataKey="key"
            className="app-table mt-2"
            expandedRows={expanded}
            onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
            rowExpansionTemplate={(r: Row) => (r.order ? orderDetail(r.order) : stockDetail(r.demand!))}
            emptyMessage="Nothing to fill."
            {...paging}
          >
            <Column expander style={{ width: "3rem" }} />
            <Column header="Kind" body={kindTags} />
            <Column header="Demand" body={productCell} />
            <Column header="Covered" body={(r: Row) => <Progress d={r} />} />
            <Column
              header="Not covered"
              body={(r: Row) => (r.notCovered > 0 ? <span className="text-orange-500 font-medium">{`${formatQty(r.notCovered)} ${r.unit}`}</span> : <span className="text-color-secondary">None</span>)}
            />
            <Column
              header="Market"
              body={(r: Row) => {
                const p = r.demand ? postOf(r.demand) : r.order?.post;
                return p ? <Tag value={p.status === "OPEN" ? "On market" : "Closed"} icon="pi pi-megaphone" severity={p.status === "OPEN" ? "info" : "secondary"} /> : null;
              }}
            />
          </DataTable>
        </SectionCard>
      )}

      {tab === "requests" && (
        <>
          <SectionCard title="Suppliers' requests on your stock demands" flush className="mb-3">
            <RequestTable
              demands={stockDemandsWithRequests}
              requestsByDemand={requestsByDemand}
              filterKey="all"
              emptyMessage="No requests yet. Add a stock demand to the market (Supply tab) for suppliers to offer on it."
              onReview={(request, demand, mode) => setModal({ kind: "review", request, demand, mode })}
            />
          </SectionCard>
          <SectionCard title="Suppliers' requests on your orders" flush>
            <DataTable value={orderRequests} dataKey="id" className="app-table" emptyMessage="No pending requests on your orders.">
              <Column header="Supplier" body={(r: SupplyRequest) => `${r.seller.firstName} ${r.seller.lastName}`} />
              <Column header="Product" field="product" />
              <Column header="Quantity" body={(r: SupplyRequest) => `${formatQty(r.quantity)} ${r.unit} · ${formatLkr(r.unitPrice)} / ${r.unit}`} />
              <Column
                header={<span className="p-hidden-accessible">Actions</span>}
                align="right"
                body={(r: SupplyRequest) => (
                  <Link href={`${basePath}/orders/${r.targetOrderId}`}>
                    <Button type="button" label="Review on the order" icon="pi pi-arrow-right" iconPos="right" text size="small" />
                  </Link>
                )}
              />
            </DataTable>
          </SectionCard>
        </>
      )}

      {modal?.kind === "demand" && (
        <DemandDialog demand={modal.demand} products={products} onClose={() => setModal(null)} onSaved={(d) => done(modal.demand ? `Saved ${d.product}.` : `Added a stock demand for ${d.product}.`)} />
      )}
      {modal?.kind === "deleteDemand" && (
        <ConfirmDeleteDialog
          header="Delete this stock demand?"
          endpoint={`/api/demands/${modal.demand.id}`}
          summary={[
            { label: "Product", value: modal.demand.product },
            { label: "Quantity", value: `${formatQty(modal.demand.quantity)} ${modal.demand.unit}` },
          ]}
          note="Its supplies are deleted with it, and it's taken off the market. Stock already received stays in your lots."
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the stock demand for ${modal.demand.product}.`)}
        >
          The demand and its supplies will be removed.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "supply" && (
        <SupplyDialog
          demand={modal.demand}
          supply={modal.supply}
          supplierNames={traders.map((t) => t.name)}
          suppliers={[]}
          onClose={() => setModal(null)}
          onSaved={(s) => done(modal.supply ? "Supply updated." : `Added ${formatQty(s.quantity)} ${s.unit} from ${s.supplierName}. Receive it under My stocks → Incoming.`)}
        />
      )}
      {modal?.kind === "deleteSupply" && (
        <ConfirmDeleteDialog
          header="Delete this supply?"
          endpoint={`/api/supplies/${modal.supply.id}`}
          summary={[
            { label: "Supplier", value: modal.supply.supplierName },
            { label: "Quantity", value: `${formatQty(modal.supply.quantity)} ${modal.supply.unit}` },
          ]}
          onClose={() => setModal(null)}
          onDeleted={() => done("Supply deleted.")}
        >
          {modal.supply.supplierName}&apos;s supply will be removed.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "markSupplied" && (
        <MarkSuppliedDialog supply={modal.supply} onClose={() => setModal(null)} onSaved={(s) => done(`${s.supplierName}'s supply is in your stock now. Record its quality check under My stocks.`)} />
      )}
      {modal?.kind === "publish" && (
        <PublishPostDialog
          demand={modal.demand}
          supplies={suppliesOf(modal.demand)}
          buyerName={sellerName}
          initialVisibleTo={["SUPPLIER"]}
          onClose={() => setModal(null)}
          onPublished={() => done(`Added ${modal.demand.product} to the market. Suppliers' requests show under Requests.`)}
        />
      )}
      {modal?.kind === "unpublish" && (
        <ConfirmDeleteDialog
          header="Remove from the market?"
          confirmLabel="Yes, remove"
          endpoint={`/api/feed/${modal.post.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Took ${modal.demand.product} off the market. Pending requests on it were cancelled.`)}
        >
          Suppliers will no longer see this demand, and their pending requests are cancelled.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "piece" && <PieceDialog order={modal.order} onClose={() => setModal(null)} onSaved={() => done("Supplier added to the order.")} />}
      {modal?.kind === "assign" && <AssignStockDialog order={modal.order} onClose={() => setModal(null)} onAssigned={done} />}
      {modal?.kind === "buy" && (
        <TradeRequestDialog
          direction="BUY"
          preset={modal.preset}
          traders={traders}
          products={products}
          orders={orders}
          demands={demands}
          onClose={() => setModal(null)}
          onSaved={(r) => done(`Added a buying request to ${r.trader.name}. Mark it accepted in My requests → Off market when they agree.`)}
        />
      )}
      {modal?.kind === "review" && (
        <ReviewRequestDialog
          request={modal.request}
          demand={modal.demand}
          mode={modal.mode}
          onClose={() => setModal(null)}
          onDone={(r) => done(r.status === "ACCEPTED" ? `Accepted. It's a supply on your stock demand; ${r.seller.firstName} now has an order to fill.` : "Request rejected.")}
        />
      )}
    </>
  );

  /** An order's supplies: pieces, stock from lots, and buying requests still pending. */
  function orderDetail(o: SellerOrder) {
    const pieces = o.pieces.filter((p) => p.status !== "CANCELLED");
    const pend = pendingBuysForOrder(o.id);
    const editable = isOrderEditable(o);
    return (
      <div className="flex flex-column gap-3 py-2">
        {editable && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" label="Add supplier" icon="pi pi-plus" size="small" outlined onClick={() => setModal({ kind: "piece", order: o })} disabled={o.unassigned <= 0} />
            <Button type="button" label="Assign from stock" icon="pi pi-box" size="small" outlined onClick={() => setModal({ kind: "assign", order: o })} disabled={o.unassigned <= 0} />
            <Button type="button" label="New buying request" icon="pi pi-send" size="small" outlined onClick={() => setModal({ kind: "buy", preset: { orderId: o.id } })} disabled={o.unassigned <= 0} />
            <Link href={`${basePath}/orders/${o.id}`}>
              <Button type="button" label={o.post ? "Market post" : "Add to market"} icon="pi pi-megaphone" size="small" text />
            </Link>
          </div>
        )}
        <DataTable
          value={[
            ...pieces.map((p) => ({ key: p.id, who: p.supplierName, quantity: p.quantity, state: p.lotCode ? `Received into stock · ${p.lotCode}` : p.status === "RECEIVED" ? "Received" : p.status === "CONFIRMED" ? "Confirmed" : "Pending", kind: "Supplier" })),
            ...o.stock.map((a) => ({ key: a.id, who: a.lines.map((l) => l.lotCode).join(", "), quantity: a.quantity, state: "From your stock", kind: "Stock" })),
            ...pend.map((r) => ({ key: r.id, who: r.who, quantity: r.quantity, state: `Buying request awaiting answer (${r.where})`, kind: "Request" })),
          ]}
          size="small"
          className="app-table"
          emptyMessage="Nothing covers this order yet."
        >
          <Column header="Source" field="kind" />
          <Column header="Who / batches" field="who" />
          <Column header="Quantity" body={(x: { quantity: number }) => `${formatQty(x.quantity)} ${o.unit}`} />
          <Column header="Status" field="state" />
        </DataTable>
      </div>
    );
  }

  /** A stock demand's supplies, with status actions, and buying requests still pending. */
  function stockDetail(d: Demand) {
    const list = suppliesOf(d);
    const pend = pendingBuysForDemand(d.id);
    const post = postOf(d);
    return (
      <div className="flex flex-column gap-3 py-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" label="Add supply" icon="pi pi-plus" size="small" outlined onClick={() => setModal({ kind: "supply", demand: d })} />
          <Button type="button" label="New buying request" icon="pi pi-send" size="small" outlined onClick={() => setModal({ kind: "buy", preset: { demandId: d.id } })} />
          {post ? (
            <Button type="button" label="Remove from market" icon="pi pi-eye-slash" size="small" text severity="secondary" onClick={() => setModal({ kind: "unpublish", post, demand: d })} />
          ) : (
            <Button type="button" label="Add to market" icon="pi pi-megaphone" size="small" text onClick={() => setModal({ kind: "publish", demand: d })} />
          )}
        </div>
        <DataTable value={list} dataKey="id" size="small" className="app-table" emptyMessage="No supplies yet.">
          <Column header="Supplier" body={(s: Supply) => (
            <span className="flex flex-column gap-1">
              <span>{s.supplierName}</span>
              {s.requestId && <Tag value="Via market" severity="info" rounded className="text-xs" />}
            </span>
          )} />
          <Column header="Quantity" body={(s: Supply) => `${formatQty(s.quantity)} ${s.unit}${s.unitPrice !== null ? ` · ${formatLkr(s.unitPrice)} / ${s.unit}` : ""}`} />
          <Column header="Day" body={(s: Supply) => formatDue(s.date, true)} />
          <Column header="Status" body={(s: Supply) => <Tag value={SUPPLY_STATUS_LABELS[s.status]} severity={SUPPLY_STATUS_SEVERITY[s.status]} />} />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(s: Supply) =>
              s.status === "SUPPLIED" ? (
                <small className="text-color-secondary">In your stock</small>
              ) : s.status === "CANCELLED" ? (
                <Button type="button" label="Restore" icon="pi pi-replay" size="small" text onClick={() => setSupplyStatus(s, "PENDING")} disabled={busy !== null} />
              ) : (
                <span className="flex justify-content-end gap-1 flex-wrap">
                  {s.status === "PENDING" && <Button type="button" label="Agreed" icon="pi pi-check" size="small" text onClick={() => setSupplyStatus(s, "AGREED")} disabled={busy !== null} />}
                  <Button type="button" label="Received" icon="pi pi-download" size="small" text onClick={() => setModal({ kind: "markSupplied", supply: s })} disabled={busy !== null} />
                  <Button type="button" icon="pi pi-times" size="small" text severity="danger" aria-label="Cancel" tooltip="Cancel" tooltipOptions={{ position: "top" }} onClick={() => setSupplyStatus(s, "CANCELLED")} disabled={busy !== null} />
                  <Button type="button" icon="pi pi-pencil" size="small" text aria-label="Edit" onClick={() => setModal({ kind: "supply", demand: d, supply: s })} disabled={busy !== null} />
                  {!s.requestId && <Button type="button" icon="pi pi-trash" size="small" text severity="danger" aria-label="Delete" onClick={() => setModal({ kind: "deleteSupply", supply: s })} disabled={busy !== null} />}
                </span>
              )
            }
          />
        </DataTable>
        {pend.length > 0 && (
          <small className="text-color-secondary">
            Waiting for an answer: {pend.map((r) => `${r.who} · ${formatQty(r.quantity)} ${d.unit} (${r.where})`).join("; ")}
          </small>
        )}
      </div>
    );
  }
}

function TabHeader({ icon, label, count, attention = false }: { icon: string; label: string; count: number; attention?: boolean }) {
  return (
    <span className="flex align-items-center gap-2">
      <i className={icon} />
      {label}
      <Tag value={String(count)} severity={count > 0 ? (attention ? "warning" : "info") : "secondary"} rounded />
    </span>
  );
}
