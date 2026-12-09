"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { InputTextarea } from "primereact/inputtextarea";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { type ReactNode, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import {
  type Demand,
  formatLkr,
  fullName,
  type OfferRequest,
  type PortalPath,
  type Product,
  type SellerOrder,
  type SupplyRequest,
  type Trader,
  type TradeRequest,
  type ReceivedTradeRequest,
} from "@/lib/types";
import { FormErrors } from "../form-errors";
import { marketHrefOf } from "../offers/offer-utils";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { SupplyRequestActions, SupplyRequestStatus } from "../supply-requests/seller-requests-view";
import { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY } from "../supply-requests/request-utils";
import { TradeRequestDialog } from "../trade-requests/trade-request-dialog";
import { TradeRequestActions, TradeRequestStatusCell } from "../trade-requests/trade-requests-table";
import { ReceivedTradeRequestActions, ReceivedTradeRequestStatus } from "./received-trade-request";
import type { BuyingSource } from "./buying-requests-table";

const SOURCES: { label: string; value: BuyingSource }[] = [
  { label: "All", value: "ALL" },
  { label: "Market", value: "MARKET" },
  { label: "Manual", value: "MANUAL" },
];

type Row =
  /** A request you sent to supply someone's post in the Market. */
  | { kind: "MARKET"; id: string; createdAt: string; r: SupplyRequest }
  /** A request someone sent on one of your offers. */
  | { kind: "RECEIVED"; id: string; createdAt: string; r: OfferRequest }
  | { kind: "MANUAL"; id: string; createdAt: string; r: TradeRequest }
  /** A manual request another AgriSync user sent you (you're their trader). */
  | { kind: "RECEIVED_MANUAL"; id: string; createdAt: string; r: ReceivedTradeRequest };

const recipient = (r: SupplyRequest) => (r.recipientRole === "SELLER" ? "seller" : r.recipientRole === "SUPPLIER" ? "supplier" : "buyer");

/**
 * Every selling request in one list, laid out like Buying: Market (sent to supply someone's post, or received on your
 * offers) and Manual (offered to a trader outside the market). Each row keeps its own actions.
 */
export function SellingRequestsTable({
  supplyRequests,
  receivedOfferRequests = [],
  receivedManual = [],
  tradeRequests,
  basePath,
  offMarket,
  initialSource = "ALL",
  onChanged,
  onError,
}: {
  /** Requests you sent to supply posts (`/api/supply-requests/mine`). */
  supplyRequests: SupplyRequest[];
  /** Requests others sent on your offers (`/api/offer-requests`). */
  receivedOfferRequests?: OfferRequest[];
  /** Manual requests others sent you where you sell (their buying requests). */
  receivedManual?: ReceivedTradeRequest[];
  /** Off-market requests; only SELL ones are shown. */
  tradeRequests: TradeRequest[];
  basePath: PortalPath;
  offMarket: { traders: Trader[]; products: Product[]; orders: SellerOrder[]; demands: Demand[] };
  initialSource?: BuyingSource;
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const [source, setSource] = useState<BuyingSource>(initialSource);
  const [adding, setAdding] = useState(false);
  const buyer = basePath === "/dashboard";

  const all = useMemo<Row[]>(
    () =>
      [
        ...supplyRequests.map((r) => ({ kind: "MARKET" as const, id: `s-${r.id}`, createdAt: r.createdAt, r })),
        ...receivedOfferRequests.map((r) => ({ kind: "RECEIVED" as const, id: `o-${r.id}`, createdAt: r.createdAt, r })),
        ...tradeRequests.filter((r) => r.direction === "SELL").map((r) => ({ kind: "MANUAL" as const, id: `t-${r.id}`, createdAt: r.createdAt, r })),
        ...receivedManual.map((r) => ({ kind: "RECEIVED_MANUAL" as const, id: `rt-${r.id}`, createdAt: r.createdAt, r })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [supplyRequests, receivedOfferRequests, tradeRequests, receivedManual],
  );
  const isManual = (x: Row) => x.kind === "MANUAL" || x.kind === "RECEIVED_MANUAL";
  const rows = source === "ALL" ? all : all.filter((x) => (source === "MARKET" ? !isManual(x) : isManual(x)));
  const pending = all.filter((x) => x.r.status === "PENDING").length;
  const paging = usePagination(rows.length, source);

  return (
    <SectionCard
      title={
        <span>
          Selling requests {pending > 0 && <Tag value={`${pending} pending`} severity="warning" rounded className="ml-2" />}
        </span>
      }
      actions={
        <span className="flex flex-wrap align-items-center gap-2">
          <SelectButton value={source} options={SOURCES} allowEmpty={false} onChange={(e) => setSource(e.value as BuyingSource)} aria-label="Filter by source" />
          <Link href={`${marketHrefOf(basePath)}?tab=demands`}>
            <Button type="button" label="Browse market" icon="pi pi-shop" outlined size="small" />
          </Link>
          <Button type="button" label="New manual request" icon="pi pi-plus" size="small" onClick={() => setAdding(true)} />
        </span>
      }
      className="mb-3"
      flush
    >
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        Market: requests you sent to supply others&apos; posts, and requests others sent on your offers. Manual: offers you track with a trader
        yourself. Pending ones can be withdrawn or answered here.
      </p>
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        className="app-table mt-2"
        emptyMessage={all.length ? "No requests match this filter." : "No selling requests yet. Offer to supply a post in the Market, or add a manual request."}
        {...paging}
      >
        <Column
          header="Source"
          body={(x: Row) =>
            x.kind === "RECEIVED_MANUAL" ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value="Manual" icon="pi pi-pencil" severity="secondary" className="white-space-nowrap" />
                <small className="text-color-secondary white-space-nowrap">Received from {x.r.from.firstName}</small>
              </span>
            ) : x.kind !== "MANUAL" ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value="Market" icon="pi pi-shop" severity="info" className="white-space-nowrap" />
                {x.kind === "RECEIVED" && <small className="text-color-secondary white-space-nowrap">Received on your offer</small>}
              </span>
            ) : (
              <Tag value="Manual" icon="pi pi-pencil" severity="secondary" className="white-space-nowrap" />
            )
          }
        />
        <Column
          header="Product"
          body={(x: Row) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{x.r.product}</span>
              <small className="text-color-secondary">
                {x.kind === "MARKET" ? (
                  <>
                    to {x.r.buyer.firstName} {x.r.buyer.lastName} ({recipient(x.r)})
                    {x.r.portionDueDate && <> · portion due {formatDue(x.r.portionDueDate)}</>}
                  </>
                ) : x.kind === "RECEIVED" ? (
                  <>from {fullName(x.r.requester)}</>
                ) : x.kind === "RECEIVED_MANUAL" ? (
                  <>
                    from {fullName(x.r.from)} · asked of you
                  </>
                ) : (
                  <>
                    to {x.r.trader.name}
                    {x.r.trader.phone ? ` · ${x.r.trader.phone}` : ""}
                  </>
                )}
              </small>
            </span>
          )}
        />
        <Column
          header="Quantity"
          body={(x: Row) => (
            <span className="flex flex-column gap-1">
              <strong className="white-space-nowrap">
                {formatQty(x.r.quantity)} {x.r.unit}
              </strong>
              <small className="text-color-secondary white-space-nowrap">
                {x.r.unitPrice === null ? "No price yet" : `${formatLkr(x.r.unitPrice)} / ${x.r.unit}`}
              </small>
            </span>
          )}
        />
        <Column header="Deliver on" body={(x: Row) => <span className="white-space-nowrap">{formatDue(x.r.date, true)}</span>} />
        <Column
          header="Status"
          body={(x: Row) =>
            x.kind === "RECEIVED_MANUAL" ? (
              <ReceivedTradeRequestStatus request={x.r} />
            ) : x.kind === "MARKET" ? (
              <SupplyRequestStatus request={x.r} />
            ) : x.kind === "RECEIVED" ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag
                  value={x.r.status === "PENDING" ? "Awaiting your review" : REQUEST_STATUS_LABELS[x.r.status]}
                  icon={REQUEST_STATUS_ICONS[x.r.status]}
                  severity={REQUEST_STATUS_SEVERITY[x.r.status]}
                  className="white-space-nowrap"
                />
                {x.r.status === "REJECTED" && x.r.rejectReason && <small className="text-color-secondary line-height-3">“{x.r.rejectReason}”</small>}
              </span>
            ) : (
              <TradeRequestStatusCell request={x.r} basePath={basePath} />
            )
          }
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(x: Row) =>
            x.kind === "RECEIVED_MANUAL" ? (
              <ReceivedTradeRequestActions request={x.r} onChanged={onChanged} />
            ) : x.kind === "MARKET" ? (
              <SupplyRequestActions request={x.r} basePath={basePath} onChanged={onChanged} onError={onError} />
            ) : x.kind === "RECEIVED" ? (
              <ReceivedOfferRequestActions request={x.r} onChanged={onChanged} />
            ) : (
              <TradeRequestActions
                request={x.r}
                traders={offMarket.traders}
                products={offMarket.products}
                orders={offMarket.orders}
                demands={offMarket.demands}
                basePath={basePath}
                onChanged={onChanged}
                onError={onError}
              />
            )
          }
        />
      </DataTable>
      {adding && (
        <TradeRequestDialog
          direction="SELL"
          traders={offMarket.traders}
          products={offMarket.products}
          orders={offMarket.orders}
          demands={offMarket.demands}
          buyer={buyer}
          onClose={() => setAdding(false)}
          onSaved={(r) => {
            setAdding(false);
            onChanged(`Added a request to ${r.trader.name}. Mark it accepted when they agree.`);
          }}
        />
      )}
    </SectionCard>
  );
}

/** Accept or Reject (with a reason) a pending request someone sent on one of your offers, as on My stocks. */
function ReceivedOfferRequestActions({ request: r, onChanged }: { request: OfferRequest; onChanged: (detail: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  if (r.status !== "PENDING") return null;
  const qty = `${formatQty(r.quantity)} ${r.unit}`;

  async function accept() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("POST", `/api/offer-requests/${r.id}/accept`);
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    onChanged(
      r.purpose === "DEMAND"
        ? `Accepted ${fullName(r.requester)}'s request for ${qty}. It's now in your orders.`
        : r.purpose === "STOCK"
          ? `Accepted ${fullName(r.requester)}'s request for ${qty} for their stock.`
          : `Accepted ${fullName(r.requester)}'s request for ${qty}. You're now a supplier on their order.`,
    );
  }

  async function reject() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("POST", `/api/offer-requests/${r.id}/reject`, { reason: reason.trim() });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    setRejecting(false);
    onChanged(`Rejected ${fullName(r.requester)}'s request.`);
  }

  return (
    <>
      <span className="flex flex-column align-items-end gap-1">
        <span className="flex flex-wrap justify-content-end gap-1">
          <Button type="button" label="Accept" icon="pi pi-check" size="small" text onClick={accept} loading={busy && !rejecting} disabled={busy} />
          <Button type="button" label="Reject" icon="pi pi-times" size="small" text severity="danger" onClick={() => setRejecting(true)} disabled={busy} />
        </span>
        {errors.length > 0 && !rejecting && <small className="app-error-text text-right">{errors.join(" ")}</small>}
      </span>
      {rejecting && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "28rem" }}
          breakpoints={{ "640px": "95vw" }}
          header={`Reject ${fullName(r.requester)}'s request?`}
          onHide={() => !busy && setRejecting(false)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Cancel" severity="secondary" outlined onClick={() => setRejecting(false)} disabled={busy} />
              <Button type="button" label="Yes, reject" severity="danger" onClick={reject} loading={busy} />
            </div>
          }
        >
          <div className="flex flex-column gap-3">
            <FormErrors errors={errors} />
            <p className="m-0 line-height-3">
              They asked for {qty} of {r.product}. They&apos;ll see it as rejected{reason.trim() ? ", with your reason" : ""}.
            </p>
            <label htmlFor="reject-offer-reason">Reason (optional)</label>
            <InputTextarea id="reject-offer-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} autoResize />
          </div>
        </Dialog>
      )}
    </>
  );
}
