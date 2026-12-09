"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { type ReactNode, useMemo, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { type Demand, formatLkr, type OfferRequest, type PortalPath, type Product, type SellerOrder, type SupplyRequest, type Trader, type TradeRequest, type ReceivedTradeRequest } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { OfferRequestActions, OfferRequestStatus } from "../offers/market-view";
import { marketHrefOf } from "../offers/offer-utils";
import { SectionCard } from "../section-card";
import { ReviewRequestDialog } from "../supply-demand/review-request-dialog";
import { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY } from "../supply-requests/request-utils";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { TradeRequestDialog } from "../trade-requests/trade-request-dialog";
import { TradeRequestActions, TradeRequestStatusCell } from "../trade-requests/trade-requests-table";
import { ReceivedTradeRequestActions, ReceivedTradeRequestStatus } from "./received-trade-request";

export type BuyingSource = "ALL" | "MARKET" | "MANUAL";
const SOURCES: { label: string; value: BuyingSource }[] = [
  { label: "All", value: "ALL" },
  { label: "Market", value: "MARKET" },
  { label: "Manual", value: "MANUAL" },
];

type Row =
  | { kind: "MARKET"; id: string; createdAt: string; r: OfferRequest }
  | { kind: "MANUAL"; id: string; createdAt: string; r: TradeRequest }
  /** A manual request another AgriSync user sent you (you're their trader). */
  | { kind: "RECEIVED_MANUAL"; id: string; createdAt: string; r: ReceivedTradeRequest }
  /** A request someone sent on one of your demand posts in the Market. */
  | { kind: "RECEIVED"; id: string; createdAt: string; r: SupplyRequest };

const POSTER_ROLE: Record<string, string> = { BUYER: "buyer", SELLER: "seller", SUPPLIER: "supplier" };

/**
 * Every buying request in one list: Market (sent on someone's stock or produce in the Market, or received on your
 * demand posts) and Manual (asked of a trader outside the market, or added by hand as a supply). They follow the same
 * flow; each row keeps its own actions.
 */
export function BuyingRequestsTable({
  offerRequests,
  tradeRequests,
  receivedRequests = [],
  receivedManual = [],
  demands = [],
  viewer,
  basePath,
  offMarket,
  link,
  title = "Buying requests",
  intro,
  initialSource = "ALL",
  extraActions,
  emptyMessage,
  onChanged,
  onError,
}: {
  offerRequests: OfferRequest[];
  /** Off-market requests; only BUY ones are shown. */
  tradeRequests: TradeRequest[];
  /** Requests others sent on your demand posts (buyers), reviewed here like on Supply & demand. */
  receivedRequests?: SupplyRequest[];
  /** Manual requests others sent you where you buy (their selling requests). */
  receivedManual?: ReceivedTradeRequest[];
  /** Your demands, for reviewing received requests. */
  demands?: Demand[];
  viewer: "BUYER" | "SELLER";
  basePath: PortalPath;
  /** What the Manual rows' forms pick from. */
  offMarket: { traders: Trader[]; products: Product[]; orders: SellerOrder[]; demands: Demand[] };
  /** Sellers: what a market request can be linked to. */
  link?: { orders: SellerOrder[]; demands: Demand[] };
  title?: ReactNode;
  intro?: ReactNode;
  initialSource?: BuyingSource;
  /** More buttons next to the source filter. */
  extraActions?: ReactNode;
  emptyMessage?: string;
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const [source, setSource] = useState<BuyingSource>(initialSource);
  const [adding, setAdding] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [reviewing, setReviewing] = useState<{ request: SupplyRequest; demand: Demand; mode: "accept" | "reject" } | null>(null);
  const buyer = basePath === "/dashboard";
  const demandById = useMemo(() => new Map(demands.map((d) => [d.id, d])), [demands]);

  const all = useMemo<Row[]>(
    () =>
      [
        ...offerRequests.map((r) => ({ kind: "MARKET" as const, id: `m-${r.id}`, createdAt: r.createdAt, r })),
        ...tradeRequests.filter((r) => r.direction === "BUY").map((r) => ({ kind: "MANUAL" as const, id: `t-${r.id}`, createdAt: r.createdAt, r })),
        ...receivedRequests.map((r) => ({ kind: "RECEIVED" as const, id: `s-${r.id}`, createdAt: r.createdAt, r })),
        ...receivedManual.map((r) => ({ kind: "RECEIVED_MANUAL" as const, id: `rt-${r.id}`, createdAt: r.createdAt, r })),
      ].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [offerRequests, tradeRequests, receivedRequests, receivedManual],
  );
  const isManual = (x: Row) => x.kind === "MANUAL" || x.kind === "RECEIVED_MANUAL";
  const rows = source === "ALL" ? all : all.filter((x) => (source === "MARKET" ? !isManual(x) : isManual(x)));
  const pending = all.filter((x) => x.r.status === "PENDING").length;
  const paging = usePagination(rows.length, source);

  return (
    <SectionCard
      title={
        <span>
          {title} {pending > 0 && <Tag value={`${pending} pending`} severity="warning" rounded className="ml-2" />}
        </span>
      }
      actions={
        <span className="flex flex-wrap align-items-center gap-2">
          <SelectButton value={source} options={SOURCES} allowEmpty={false} onChange={(e) => setSource(e.value as BuyingSource)} aria-label="Filter by source" />
          {extraActions}
          <Link href={`${marketHrefOf(basePath)}?tab=stocks`}>
            <Button type="button" label="Browse market" icon="pi pi-shop" outlined size="small" />
          </Link>
          <Button type="button" label="New manual request" icon="pi pi-plus" size="small" onClick={() => setAdding(true)} />
        </span>
      }
      className="mb-3"
      flush
    >
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        {intro ??
          "Market: requests you sent on others' stock and produce. Manual: requests you track with a trader yourself, including supplies you add by hand. Both follow the same flow: pending until agreed, then received into your stock."}
      </p>
      {errors.length > 0 && (
        <div className="px-4 pt-3">
          <FormErrors errors={errors} />
        </div>
      )}
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        className="app-table mt-2"
        emptyMessage={emptyMessage ?? (all.length ? "No requests match this filter." : "No buying requests yet. Request stock in the Market, or add a manual request or supply.")}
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
                {x.kind === "RECEIVED" && <small className="text-color-secondary white-space-nowrap">Received on your demand post</small>}
              </span>
            ) : (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value="Manual" icon="pi pi-pencil" severity="secondary" className="white-space-nowrap" />
                {x.r.fromSupply && <small className="text-color-secondary white-space-nowrap">Added as a supply</small>}
              </span>
            )
          }
        />
        <Column
          header="Product"
          body={(x: Row) =>
            x.kind === "RECEIVED_MANUAL" ? (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{x.r.product}</span>
                <small className="text-color-secondary">
                  from {x.r.from.firstName} {x.r.from.lastName} · offered to you
                </small>
              </span>
            ) : x.kind === "RECEIVED" ? (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{x.r.product}</span>
                <small className="text-color-secondary">
                  from {x.r.seller.firstName} {x.r.seller.lastName}
                  {x.r.portionDueDate && <> · portion due {formatDue(x.r.portionDueDate)}</>}
                </small>
                <small className="text-color-secondary">{x.r.demandId ? `For demand · ${x.r.product}` : "Its demand was deleted"}</small>
              </span>
            ) : x.kind === "MARKET" ? (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{x.r.product}</span>
                <small className="text-color-secondary">
                  from {x.r.poster.firstName} {x.r.poster.lastName} ({POSTER_ROLE[x.r.posterRole] ?? x.r.posterRole.toLowerCase()})
                  {x.r.portionDueDate && <> · portion due {formatDue(x.r.portionDueDate)}</>}
                </small>
                {viewer === "SELLER" && (
                  // Requests are for your stock; one linked later says where it goes.
                  x.r.purpose !== "STOCK" && <small className="text-color-secondary">{x.r.purpose === "DEMAND" ? "Linked to a stock demand" : "Linked to an order"}</small>
                )}
              </span>
            ) : (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{x.r.product}</span>
                <small className="text-color-secondary">
                  from {x.r.trader.name}
                  {x.r.trader.phone ? ` · ${x.r.trader.phone}` : ""}
                </small>
                <small className="text-color-secondary">
                  {x.r.forStock
                    ? "For my stock"
                    : x.r.demandId
                      ? `For ${buyer ? "demand" : "stock demand"} · ${x.r.demandLabel}`
                      : `For ${x.r.targetOrderBuyer ?? "an order"}'s order`}
                </small>
              </span>
            )
          }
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
        <Column header="Wanted on" body={(x: Row) => <span className="white-space-nowrap">{formatDue(x.r.date, true)}</span>} />
        <Column
          header="Status"
          body={(x: Row) =>
            x.kind === "RECEIVED_MANUAL" ? (
              <ReceivedTradeRequestStatus request={x.r} />
            ) : x.kind === "RECEIVED" ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag
                  value={x.r.status === "PENDING" ? "Awaiting your review" : REQUEST_STATUS_LABELS[x.r.status]}
                  icon={REQUEST_STATUS_ICONS[x.r.status]}
                  severity={REQUEST_STATUS_SEVERITY[x.r.status]}
                  className="white-space-nowrap"
                />
                {x.r.status === "ACCEPTED" && <small className="text-color-secondary">Added to your supplies</small>}
              </span>
            ) : x.kind === "MARKET" ? (
              <OfferRequestStatus request={x.r} />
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
            ) : x.kind === "RECEIVED" ? (
              x.r.status === "PENDING" && x.r.demandId && demandById.has(x.r.demandId) ? (
                <span className="flex flex-wrap justify-content-end gap-1">
                  <Button
                    type="button"
                    label="Accept"
                    icon="pi pi-check"
                    size="small"
                    text
                    onClick={() => setReviewing({ request: x.r, demand: demandById.get(x.r.demandId!)!, mode: "accept" })}
                  />
                  <Button
                    type="button"
                    label="Reject"
                    icon="pi pi-times"
                    size="small"
                    text
                    severity="danger"
                    onClick={() => setReviewing({ request: x.r, demand: demandById.get(x.r.demandId!)!, mode: "reject" })}
                  />
                </span>
              ) : null
            ) : x.kind === "MARKET" ? (
              <OfferRequestActions request={x.r} viewer={viewer} link={link} onChanged={onChanged} onError={setErrors} />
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
      {reviewing && (
        <ReviewRequestDialog
          request={reviewing.request}
          demand={reviewing.demand}
          mode={reviewing.mode}
          onClose={() => setReviewing(null)}
          onDone={(r) => {
            setReviewing(null);
            onChanged(
              r.status === "ACCEPTED"
                ? `Added ${r.seller.firstName} ${r.seller.lastName}'s ${formatQty(r.quantity)} ${r.unit} of ${r.product} to your supplies as Pending.`
                : `Rejected ${r.seller.firstName} ${r.seller.lastName}'s request for ${r.product}.`,
            );
          }}
        />
      )}
      {adding && (
        <TradeRequestDialog
          direction="BUY"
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
