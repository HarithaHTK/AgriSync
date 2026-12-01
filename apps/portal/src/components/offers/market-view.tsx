"use client";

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
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { PAGE_SIZE } from "@/lib/pagination";
import { type Demand, formatLkr, type OfferRequest, type ProduceOffer, type SellerOrder } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { OfferRequestDialog } from "./offer-request-dialog";
import {
  availabilityText,
  offerState,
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
const POSTER_FILTER = [
  { label: "Sellers and suppliers", value: ALL },
  { label: "Sellers", value: "SELLER" },
  { label: "Suppliers", value: "SUPPLIER" },
];

/**
 * The produce market: offers from sellers and suppliers (buyers) or from suppliers (sellers). Request part of one for
 * a demand (buyers) or an order (sellers); the poster accepts or rejects it. Below: the requests you've sent.
 */
export function MarketView({
  offers,
  myRequests,
  viewer,
  demands = [],
  orders = [],
}: {
  offers: ProduceOffer[];
  myRequests: OfferRequest[];
  viewer: "BUYER" | "SELLER";
  demands?: Demand[];
  orders?: SellerOrder[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [requesting, setRequesting] = useState<ProduceOffer | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [posterFilter, setPosterFilter] = useState(ALL);
  const [first, setFirst] = useState(0);
  const pendingByOffer = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of myRequests) if (r.status === "PENDING" && r.offerId) map.set(r.offerId, (map.get(r.offerId) ?? 0) + 1);
    return map;
  }, [myRequests]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offers.filter(
      (o) =>
        (statusFilter === ALL || o.status === statusFilter) &&
        (posterFilter === ALL || o.posterRole === posterFilter) &&
        (!q ||
          o.product.toLowerCase().includes(q) ||
          (o.category ?? "").toLowerCase().includes(q) ||
          (o.location ?? "").toLowerCase().includes(q) ||
          `${o.postedBy.firstName} ${o.postedBy.lastName}`.toLowerCase().includes(q)),
    );
  }, [offers, search, statusFilter, posterFilter]);
  const page = visible.slice(first, first + PAGE_SIZE);
  const openCount = offers.filter((o) => o.status === "OPEN" && !o.expired).length;
  const setFilter = (fn: () => void) => {
    fn();
    setFirst(0);
  };

  return (
    <>
      <Toast ref={toast} />
      <SectionCard title={<span>{viewer === "BUYER" ? "Market" : "Supplier produce"} <Tag value={`${openCount} open`} severity="success" rounded className="ml-2" /></span>} flush>
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          {viewer === "BUYER"
            ? "Produce sellers and suppliers have ready to sell. Found something you need? Request part of it for one of your demands; if the poster accepts, it's added to your supplies at their price."
            : "Produce suppliers have ready to sell. Request part of an offer for one of your orders; if the supplier accepts, they're added to the order as a confirmed supplier at their price."}
        </p>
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
          {viewer === "BUYER" && (
            <Dropdown value={posterFilter} options={POSTER_FILTER} onChange={(e) => setFilter(() => setPosterFilter(e.value as string))} aria-label="Filter by who posted" style={{ minWidth: "12rem" }} />
          )}
        </div>
        <div className="grid px-4 pb-4 m-0">
          {page.length ? (
            page.map((o) => (
              <div key={o.id} className="col-12 lg:col-6 p-2">
                <OfferCard offer={o} pending={pendingByOffer.get(o.id) ?? 0} onRequest={() => setRequesting(o)} />
              </div>
            ))
          ) : (
            <p className="col-12 text-color-secondary m-0 py-4 text-center">
              {offers.length ? "No offers match your filters." : "No produce has been published yet."}
            </p>
          )}
        </div>
        {visible.length > PAGE_SIZE && <Paginator first={first} rows={PAGE_SIZE} totalRecords={visible.length} onPageChange={(e) => setFirst(e.first)} />}
      </SectionCard>

      <SentRequests requests={myRequests} viewer={viewer} onChanged={(detail) => {
        toast.current?.show({ severity: "success", summary: "Done", detail, life: 5000 });
        router.refresh();
      }} />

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

function OfferCard({ offer: o, pending, onRequest }: { offer: ProduceOffer; pending: number; onRequest: () => void }) {
  const qty = qtyOf(o.unit);
  const state = offerState(o);
  const requestable = o.status === "OPEN" && !o.expired && o.available > 0;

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
        <Tag value={state.label} icon={state.icon} severity={state.severity} />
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
      <small className="text-color-secondary">
        <i className="pi pi-calendar text-xs mr-1" />
        {availabilityText(o)}
      </small>
      {o.notes && <small className="text-color-secondary line-height-3">{o.notes}</small>}
      <div className="flex align-items-center justify-content-between gap-2 mt-auto pt-2">
        <small className="text-color-secondary">{pending > 0 ? `You have ${pending} pending request${pending === 1 ? "" : "s"}` : " "}</small>
        <Button label="Request" icon="pi pi-send" size="small" onClick={onRequest} disabled={!requestable} />
      </div>
    </article>
  );
}

function SentRequests({
  requests,
  viewer,
  onChanged,
}: {
  requests: OfferRequest[];
  viewer: "BUYER" | "SELLER";
  onChanged: (message: string) => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function withdraw(r: OfferRequest) {
    setBusy(r.id);
    setErrors([]);
    const result = await apiRequest("POST", `/api/offer-requests/${r.id}/withdraw`);
    setBusy(null);
    if (!result.ok) return setErrors(result.errors);
    onChanged(`Withdrew your request for ${r.product}.`);
  }

  return (
    <SectionCard title="My requests on offers" className="mt-3" flush>
      {errors.length > 0 && (
        <div className="px-4 pt-3">
          <FormErrors errors={errors} />
        </div>
      )}
      <DataTable value={requests} dataKey="id" size="small" className="app-table" emptyMessage="You haven't requested any produce yet." paginator={requests.length > PAGE_SIZE} rows={PAGE_SIZE}>
        <Column
          header="Product"
          body={(r: OfferRequest) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{r.product}</span>
              <small className="text-color-secondary">
                from {r.poster.firstName} {r.poster.lastName} ({POSTER_LABEL[r.posterRole].toLowerCase()})
                {r.portionDueDate && <> · portion due {formatDue(r.portionDueDate)}</>}
              </small>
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
        <Column
          header="Status"
          body={(r: OfferRequest) => (
            <span className="flex flex-column gap-1 align-items-start">
              <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
              {r.status === "ACCEPTED" && (
                <small className="text-color-secondary line-height-3">
                  {viewer === "BUYER" ? "Added to your supplies" : "Added to your order"}
                </small>
              )}
              {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary line-height-3">“{r.rejectReason}”</small>}
            </span>
          )}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: OfferRequest) =>
            r.status === "PENDING" ? (
              <Button label="Withdraw" icon="pi pi-undo" size="small" text severity="secondary" onClick={() => withdraw(r)} loading={busy === r.id} disabled={!!busy} />
            ) : null
          }
        />
      </DataTable>
    </SectionCard>
  );
}
