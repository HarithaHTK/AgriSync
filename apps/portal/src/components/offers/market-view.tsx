"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Paginator } from "primereact/paginator";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { PAGE_SIZE } from "@/lib/pagination";
import { type Demand, formatLkr, type OfferRequest, type ProduceOffer, type SellerOrder } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { OfferDialog } from "./offer-dialog";
import { OfferRequestDialog } from "./offer-request-dialog";
import { LinkDemandDialog } from "../trade-requests/link-demand-dialog";
import {
  availabilityText,
  harvestTag,
  offerState,
  PLAN_RISK_TAG,
  POSTER_ICON,
  POSTER_LABEL,
  qtyOf,
  REQUEST_STATUS_ICONS,
  REQUEST_STATUS_LABELS,
  REQUEST_STATUS_SEVERITY,
  requestTotal,
} from "./offer-utils";

const ALL = "__all";
const STATUS_FILTER = [
  { label: "Open", value: "OPEN" },
  { label: "Open and closed", value: ALL },
  { label: "Closed", value: "CLOSED" },
];
/** Produce on hand vs crops not harvested yet (or available from a later day), to plan supply ahead. */
const AVAILABILITY_FILTER = [
  { label: "Now and upcoming", value: ALL },
  { label: "Available now", value: "now" },
  { label: "Upcoming harvest", value: "upcoming" },
];

/**
 * A list of produce offers. Request part of one for a demand (buyers) or an order (sellers); the poster accepts or
 * rejects it. Below: the requests you've sent, or (with `requestsHref`) a link to where they're listed instead.
 * `readOnly` lists offers just to compare (suppliers looking at sellers' stock and other suppliers' produce): no
 * Request button and no sent requests.
 */
export function MarketView({
  offers,
  myRequests = [],
  viewer,
  title,
  intro,
  readOnly = false,
  requestsHref,
  demands = [],
  orders = [],
  mineIds,
}: {
  offers: ProduceOffer[];
  /** The viewer's own offers (shown when they choose to): tagged, and never requestable. */
  mineIds?: Set<string>;
  myRequests?: OfferRequest[];
  viewer: "BUYER" | "SELLER";
  title: ReactNode;
  intro: ReactNode;
  readOnly?: boolean;
  /** Sellers: their sent requests live on My requests › Buying, so link there instead of repeating the table. */
  requestsHref?: string;
  demands?: Demand[];
  orders?: SellerOrder[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [requesting, setRequesting] = useState<ProduceOffer | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [availability, setAvailability] = useState(ALL);
  const [first, setFirst] = useState(0);
  /** Each offer's pending count and the viewer's latest request on it, so they can see where it stands. */
  const pendingByOffer = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of myRequests) if (r.status === "PENDING" && r.offerId) map.set(r.offerId, (map.get(r.offerId) ?? 0) + 1);
    return map;
  }, [myRequests]);
  const latestByOffer = useMemo(() => {
    const map = new Map<string, OfferRequest>();
    for (const r of myRequests) {
      if (!r.offerId) continue;
      const seen = map.get(r.offerId);
      if (!seen || r.createdAt > seen.createdAt) map.set(r.offerId, r);
    }
    return map;
  }, [myRequests]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offers.filter(
      (o) =>
        (statusFilter === ALL || o.status === statusFilter) &&
        (availability === ALL || (availability === "upcoming") === o.upcoming) &&
        (!q ||
          o.product.toLowerCase().includes(q) ||
          (o.category ?? "").toLowerCase().includes(q) ||
          (o.location ?? "").toLowerCase().includes(q) ||
          `${o.postedBy.firstName} ${o.postedBy.lastName}`.toLowerCase().includes(q)),
    );
  }, [offers, search, statusFilter, availability]);
  const page = visible.slice(first, first + PAGE_SIZE);
  const openCount = offers.filter((o) => o.status === "OPEN" && !o.expired).length;
  const setFilter = (fn: () => void) => {
    fn();
    setFirst(0);
  };

  return (
    <>
      <Toast ref={toast} />
      <SectionCard title={<span>{title} <Tag value={`${openCount} open`} severity="success" rounded className="ml-2" /></span>} flush>
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{intro}</p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText
              value={search}
              onChange={(e) => setFilter(() => setSearch(e.target.value))}
              placeholder="Search products, places or names"
              aria-label="Search"
              className="w-full"
            />
          </IconField>
          <Dropdown value={statusFilter} options={STATUS_FILTER} onChange={(e) => setFilter(() => setStatusFilter(e.value as string))} aria-label="Filter by status" style={{ minWidth: "11rem" }} />
          <Dropdown value={availability} options={AVAILABILITY_FILTER} onChange={(e) => setFilter(() => setAvailability(e.value as string))} aria-label="Filter by availability" style={{ minWidth: "12rem" }} />
        </div>
        <div className="grid px-4 pb-4 m-0">
          {page.length ? (
            page.map((o) => (
              <div key={o.id} className="col-12 lg:col-6 p-2">
                <OfferCard
                  offer={o}
                  pending={pendingByOffer.get(o.id) ?? 0}
                  latest={latestByOffer.get(o.id)}
                  requestsHref={requestsHref}
                  mine={!!mineIds?.has(o.id)}
                  onRequest={readOnly || mineIds?.has(o.id) ? undefined : () => setRequesting(o)}
                />
              </div>
            ))
          ) : (
            <p className="col-12 text-color-secondary m-0 py-4 text-center">
              {offers.length ? "No offers match your filters." : "No produce has been added to the market yet."}
            </p>
          )}
        </div>
        {visible.length > PAGE_SIZE && <Paginator first={first} rows={PAGE_SIZE} totalRecords={visible.length} onPageChange={(e) => setFirst(e.first)} />}
      </SectionCard>

      {!readOnly && requestsHref && <RequestsLink requests={myRequests} href={requestsHref} />}

      {!readOnly && !requestsHref && (
        <OfferRequestsTable requests={myRequests} viewer={viewer} onChanged={(detail) => {
          toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
          router.refresh();
        }} />
      )}

      {requesting && (
        <OfferRequestDialog
          offer={requesting}
          viewer={viewer}
          demands={demands}
          orders={orders}
          onClose={() => setRequesting(null)}
          onSent={(r) => {
            setRequesting(null);
            toast.current?.show({
              severity: "success",
              summary: "Request sent",
              detail: `${r.poster.firstName} ${r.poster.lastName} will review your request for ${qtyOf(r.unit)(r.quantity)} of ${r.product}.`,
              life: 5000,
            });
            router.refresh();
          }}
        />
      )}
    </>
  );
}

/** One offer. Without `onRequest` it's view-only: no Request button. */
function OfferCard({
  offer: o,
  pending,
  latest,
  requestsHref,
  mine = false,
  onRequest,
}: {
  offer: ProduceOffer;
  pending: number;
  /** The viewer's most recent request on this offer, if any. */
  latest?: OfferRequest;
  requestsHref?: string;
  mine?: boolean;
  onRequest?: () => void;
}) {
  const qty = qtyOf(o.unit);
  const state = offerState(o);
  const requestable = o.status === "OPEN" && !o.expired && o.available > 0;
  const harvest = harvestTag(o);

  return (
    <article className="border-1 surface-border border-round p-3 flex flex-column gap-2 h-full" style={requestable ? undefined : { opacity: 0.8 }}>
      <header className="flex justify-content-between align-items-start gap-2">
        <span className="flex flex-column gap-1">
          <span className="flex align-items-center gap-2 flex-wrap">
            <strong className="text-lg">{o.product}</strong>
            <small className="text-color-secondary">{o.category ?? "Uncategorized"}</small>
          </span>
          <small className="text-color-secondary flex align-items-center gap-1 flex-wrap">
            <i className={`${POSTER_ICON[o.posterRole]} text-xs`} />
            {o.postedBy.firstName} {o.postedBy.lastName} · {POSTER_LABEL[o.posterRole]}
            {o.location && (
              <>
                {" "}
                · <i className="pi pi-map-marker text-xs" /> {o.location}
              </>
            )}
          </small>
        </span>
        <span className="flex align-items-center gap-1 flex-shrink-0">
          {mine && <Tag value="Yours" icon="pi pi-user" severity="info" />}
          <Tag value={state.label} icon={state.icon} severity={state.severity} />
        </span>
      </header>
      <div className="flex flex-wrap gap-4 align-items-end">
        <span className="flex flex-column">
          <small className="text-color-secondary">Price</small>
          <strong className="text-xl">
            {formatLkr(o.unitPrice)} <span className="text-base font-normal text-color-secondary">/ {o.unit}</span>
          </strong>
        </span>
        <span className="flex flex-column">
          <small className="text-color-secondary">Available</small>
          <strong className="text-xl">
            {qty(o.available)} <span className="text-base font-normal text-color-secondary">of {qty(o.quantity)}</span>
          </strong>
        </span>
      </div>
      <small className="text-color-secondary flex align-items-center gap-2 flex-wrap">
        <span>
          <i className="pi pi-calendar text-xs mr-1" />
          {availabilityText(o)}
        </span>
        {harvest && (
          <Tag
            value={harvest.label}
            icon={harvest.icon}
            severity="warning"
            className="text-xs"
            title="Not harvested yet: you can commit to it now, and it's delivered once harvested."
          />
        )}
      </small>
      {o.notes && <small className="text-color-secondary line-height-3">{o.notes}</small>}
      {onRequest && (
        <div className="flex align-items-center justify-content-between gap-2 mt-auto pt-2">
          {latest ? (
            <MyRequestTag request={latest} pending={pending} href={requestsHref} />
          ) : (
            <small className="text-color-secondary"> </small>
          )}
          <Button label="Request" icon="pi pi-send" size="small" onClick={onRequest} disabled={!requestable} />
        </div>
      )}
    </article>
  );
}

/** Where the viewer's latest request on an offer stands, linking to their full list when there is one. */
function MyRequestTag({ request: r, pending, href }: { request: OfferRequest; pending: number; href?: string }) {
  const value =
    r.status === "PENDING"
      ? `You requested ${formatQty(r.quantity)} ${r.unit}${pending > 1 ? ` (+${pending - 1} more)` : ""} · awaiting review`
      : `Your request for ${formatQty(r.quantity)} ${r.unit}: ${REQUEST_STATUS_LABELS[r.status].toLowerCase()}`;
  const tag = <Tag value={value} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="text-xs" />;
  return href ? (
    <Link href={href} className="no-underline" title="See it in My requests">
      {tag}
    </Link>
  ) : (
    tag
  );
}

/** A one-line pointer to the full list of sent requests, with how many are still awaiting review. */
function RequestsLink({ requests, href }: { requests: OfferRequest[]; href: string }) {
  const pending = requests.filter((r) => r.status === "PENDING").length;
  return (
    <div className="flex flex-wrap align-items-center justify-content-between gap-2 mt-3 px-3 py-2 border-1 surface-border border-round">
      <small className="text-color-secondary flex align-items-center gap-2">
        <i className="pi pi-send" />
        {pending > 0
          ? `You have ${pending} request${pending === 1 ? "" : "s"} awaiting review here.`
          : requests.length
            ? "None of your requests here are awaiting review."
            : "You haven't requested anything here yet."}
      </small>
      <Link href={href}>
        <Button type="button" label="View in My requests" icon="pi pi-arrow-right" iconPos="right" size="small" text />
      </Link>
    </div>
  );
}

/** What an accepted request became, in a line. */
const ACCEPTED_NOTE: Record<OfferRequest["purpose"], string> = {
  DEMAND: "Added to your supplies",
  ORDER: "Added to your order",
  STOCK: "Bought for your stock",
};

/**
 * Offer requests you've sent, with Withdraw for pending ones and, for stock you bought, List as my stock (which
 * publishes it as your own offer). Used under the Market tabs and on the seller's My requests › Buying tab.
 */
export function OfferRequestsTable({
  requests,
  viewer,
  onChanged,
  title = "My requests on offers",
  actions,
  emptyMessage = "You haven't requested any produce yet.",
  className = "mt-3",
  link,
}: {
  /** Sellers: what a request can be linked to (orders and stock demands). Leave out to hide Link. */
  link?: { orders: SellerOrder[]; demands: Demand[] };
  requests: OfferRequest[];
  viewer: "BUYER" | "SELLER";
  onChanged: (message: string) => void;
  title?: ReactNode;
  actions?: ReactNode;
  emptyMessage?: string;
  className?: string;
}) {
  const [errors, setErrors] = useState<string[]>([]);

  return (
    <SectionCard title={title} actions={actions} className={className} flush>
      {errors.length > 0 && (
        <div className="px-4 pt-3">
          <FormErrors errors={errors} />
        </div>
      )}
      <DataTable value={requests} dataKey="id" size="small" className="app-table" emptyMessage={emptyMessage} paginator={requests.length > PAGE_SIZE} rows={PAGE_SIZE}>
        <Column
          header="Product"
          body={(r: OfferRequest) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{r.product}</span>
              <small className="text-color-secondary">
                from {r.poster.firstName} {r.poster.lastName} ({POSTER_LABEL[r.posterRole].toLowerCase()})
                {r.portionDueDate && <> · portion due {formatDue(r.portionDueDate)}</>}
              </small>
              {viewer === "SELLER" && (
                <small className="text-color-secondary flex align-items-center gap-1">
                  <i className={`${r.purpose === "STOCK" ? "pi pi-warehouse" : r.purpose === "DEMAND" ? "pi pi-arrow-right-arrow-left" : "pi pi-box"} text-xs`} />
                  {r.purpose === "STOCK" ? "For my stock" : r.purpose === "DEMAND" ? "For a stock demand" : "For an order"}
                </small>
              )}
            </span>
          )}
        />
        <Column
          header="Quantity"
          body={(r: OfferRequest) => (
            <span className="flex flex-column gap-1">
              <strong className="white-space-nowrap">{qtyOf(r.unit)(r.quantity)}</strong>
              <small className="text-color-secondary white-space-nowrap">
                {formatLkr(r.unitPrice)} / {r.unit} · {formatLkr(requestTotal(r))}
              </small>
            </span>
          )}
        />
        <Column header="Wanted on" body={(r: OfferRequest) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
        <Column header="Status" body={(r: OfferRequest) => <OfferRequestStatus request={r} />} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: OfferRequest) => (
            <OfferRequestActions request={r} viewer={viewer} link={link} onChanged={onChanged} onError={(e) => setErrors(e)} />
          )}
        />
      </DataTable>
    </SectionCard>
  );
}

/** An offer request's status, with what happened next (accepted note, decline reason, crop risk). */
export function OfferRequestStatus({ request: r }: { request: OfferRequest }) {
  return (
    <span className="flex flex-column gap-1 align-items-start">
      <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
      {r.status === "ACCEPTED" && (
        <small className="text-color-secondary line-height-3">{r.purpose === "STOCK" && r.stockOfferId ? "Listed in My stocks" : ACCEPTED_NOTE[r.purpose]}</small>
      )}
      {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary line-height-3">“{r.rejectReason}”</small>}
      {r.planRisk && (
        <Tag value={PLAN_RISK_TAG[r.planRisk].label} title={PLAN_RISK_TAG[r.planRisk].title} icon="pi pi-exclamation-triangle" severity="danger" className="white-space-nowrap" />
      )}
    </span>
  );
}

/**
 * What you can do with one offer request you sent: Withdraw while pending; sellers can change what it's for, and list
 * stock they bought as their own offer.
 */
export function OfferRequestActions({
  request: r,
  viewer,
  link,
  onChanged,
  onError,
}: {
  request: OfferRequest;
  viewer: "BUYER" | "SELLER";
  /** Sellers: what a request can be linked to. Leave out to hide Link. */
  link?: { orders: SellerOrder[]; demands: Demand[] };
  onChanged: (message: string) => void;
  onError: (errors: string[]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState<OfferRequest | null>(null);
  const [linking, setLinking] = useState<OfferRequest | null>(null);
  /** Pending, or accepted for stock (not listed, not received): what it's for can still change. */
  const linkable = !!link && viewer === "SELLER" && (r.status === "PENDING" || (r.status === "ACCEPTED" && r.purpose === "STOCK" && !r.stockOfferId && !r.receivedAt));

  async function withdraw() {
    setBusy(true);
    onError([]);
    const result = await apiRequest("POST", `/api/offer-requests/${r.id}/withdraw`);
    setBusy(false);
    if (!result.ok) return onError(result.errors);
    onChanged(`Withdrew your request for ${r.product}.`);
  }

  return (
    <>
      {r.status === "PENDING" ? (
        <span className="flex flex-wrap justify-content-end gap-1">
          {linkable && (
            <Button icon="pi pi-link" size="small" text aria-label="Change what it's for" tooltip="Change what it's for" tooltipOptions={{ position: "top" }} onClick={() => setLinking(r)} disabled={busy} />
          )}
          <Button label="Withdraw" icon="pi pi-undo" size="small" text severity="secondary" onClick={withdraw} loading={busy} disabled={busy} />
        </span>
      ) : r.status === "ACCEPTED" && r.purpose === "STOCK" && !r.stockOfferId ? (
        <span className="flex flex-wrap justify-content-end gap-1">
          {linkable && <Button label="Link to demand" icon="pi pi-link" size="small" text onClick={() => setLinking(r)} />}
          {!r.receivedAt && <Button label="List as my stock" icon="pi pi-megaphone" size="small" outlined onClick={() => setListing(r)} />}
        </span>
      ) : null}
      {linking && link && (
        <LinkDemandDialog
          kind="OFFER"
          request={linking}
          orders={link.orders}
          demands={link.demands}
          onClose={() => setLinking(null)}
          onDone={(d) => {
            setLinking(null);
            onChanged(d);
          }}
        />
      )}
      {listing && (
        <OfferDialog
          fromRequest={listing}
          onClose={() => setListing(null)}
          onSaved={(o) => {
            setListing(null);
            onChanged(`Listed ${qtyOf(o.unit)(o.quantity)} of ${o.product} in My stocks. Add it to the market from there when you're ready.`);
          }}
        />
      )}
    </>
  );
}
