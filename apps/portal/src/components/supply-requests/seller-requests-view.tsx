"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import { formatLkr, PERIOD_LABELS, type SupplyRequest } from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { marketHrefOf } from "../offers/offer-utils";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { PIECE_STATUS_LABELS } from "../orders/order-utils";
import { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, REQUEST_STATUSES, requestTotal } from "./request-utils";

const ALL = "__all";
const STATUS_FILTER = [{ label: "Any status", value: ALL }, ...REQUEST_STATUSES.map((s) => ({ label: REQUEST_STATUS_LABELS[s], value: s }))];

export const party = (r: SupplyRequest) => (r.recipientRole === "SELLER" ? "seller" : r.recipientRole === "SUPPLIER" ? "supplier" : "buyer");

/** Explains a request's status in a line, e.g. why it was cancelled. */
export function statusNote(r: SupplyRequest): string | null {
  switch (r.status) {
    case "ACCEPTED":
      if (r.targetOrderId || r.pieceId) {
        return `You're a supplier on the ${party(r)}'s order${r.pieceStatus ? ` · ${PIECE_STATUS_LABELS[r.pieceStatus].toLowerCase()}` : ""}`;
      }
      return "Added to the buyer's supplies · now in Orders";
    case "REJECTED":
      return r.rejectReason ? `“${r.rejectReason}”` : null;
    case "CANCELLED":
      if (r.recipientRole !== "BUYER") return `The ${party(r)} removed the post, or the order closed`;
      return r.demandId ? "The buyer removed the post or stopped sharing it" : "The buyer withdrew the demand";
    case "PENDING":
      return r.postStatus === "CLOSED" ? "The post has since closed" : null;
    default:
      return null;
  }
}

/** The seller's or supplier's requests with a status filter, search, and Withdraw for pending ones. */
export function SellerRequestsView({
  requests,
  basePath,
  title = "My requests",
}: {
  requests: SupplyRequest[];
  /** "/dashboard" (buyers), "/seller" or "/supplier": where the market and orders live. */
  basePath: string;
  title?: string;
}) {
  const isSupplier = basePath === "/supplier";
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter(
      (r) =>
        (statusFilter === ALL || r.status === statusFilter) &&
        (!q || r.product.toLowerCase().includes(q) || `${r.buyer.firstName} ${r.buyer.lastName}`.toLowerCase().includes(q)),
    );
  }, [requests, search, statusFilter]);
  const filterKey = [search.trim(), statusFilter].join("|");
  const paging = usePagination(visible.length, filterKey);
  const pendingCount = requests.filter((r) => r.status === "PENDING").length;

  const changed = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Done", detail, life: 4000 });
    router.refresh();
  };
  const failed = (detail: string) => toast.current?.show({ severity: "error", summary: "Couldn't withdraw", detail, life: 6000 });

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title={
          <span>
            {title} {pendingCount > 0 && <Tag value={`${pendingCount} awaiting review`} severity="warning" rounded className="ml-2" />}
          </span>
        }
        actions={<Link href={`${marketHrefOf(basePath)}?tab=demands`}><Button type="button" label="Browse market" icon="pi pi-megaphone" outlined size="small" /></Link>}
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          {isSupplier
            ? "Buyers, sellers and other suppliers review each request. A seller or supplier who accepts adds you to their order as a supplier; a buyer who accepts adds it to their supplies and it becomes one of your orders. "
            : basePath === "/dashboard"
              ? "Offers of your extra stock to other buyers' demands and to sellers' and suppliers' orders. A buyer who accepts adds it to their supplies and it becomes one of your orders; a seller or supplier who accepts adds you to their order as a supplier. "
              : "Buyers review each request. Once accepted it's added to their supplies and becomes one of your orders. "}
          You can withdraw a request while it&apos;s awaiting review.
        </p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products or names" aria-label="Search" className="w-full" />
          </IconField>
          <Dropdown
            value={statusFilter}
            options={STATUS_FILTER}
            onChange={(e) => setStatusFilter(e.value as string)}
            aria-label="Filter by status"
            style={{ minWidth: "11rem" }}
          />
        </div>
        <DataTable
          value={visible}
          dataKey="id"
          size="small"
          className="app-table"
          emptyMessage={requests.length ? "No requests match your filters." : "No requests yet. Find a post in the market and choose “Request to supply”."}
          {...paging}
        >
          <Column
            header="Product"
            body={(r: SupplyRequest) => (
              <span className="flex flex-column gap-1">
                <span className="font-medium">{r.product}</span>
                <small className="text-color-secondary">
                  {PERIOD_LABELS[r.period]} · {formatPeriod(r)}
                  {r.portionDueDate && ` · portion due ${formatDue(r.portionDueDate)}`}
                </small>
              </span>
            )}
          />
          <Column
            header="To"
            body={(r: SupplyRequest) => (
              <span className="flex flex-column gap-1 align-items-start">
                <span>
                  {r.buyer.firstName} {r.buyer.lastName}
                </span>
                <small className="text-color-secondary">
                  {r.recipientRole === "SELLER" ? "Seller" : r.recipientRole === "SUPPLIER" ? "Supplier" : isSupplier ? "Buyer · direct" : "Buyer"}
                </small>
              </span>
            )}
          />
          <Column
            header="Offer"
            body={(r: SupplyRequest) => (
              <span className="flex flex-column gap-1">
                <strong className="white-space-nowrap">
                  {formatQty(r.quantity)} {r.unit}
                </strong>
                <small className="text-color-secondary white-space-nowrap">
                  {formatLkr(r.unitPrice)} / {r.unit} · {formatLkr(requestTotal(r))}
                </small>
              </span>
            )}
          />
          <Column header="Delivery" body={(r: SupplyRequest) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
          <Column header="Status" body={(r: SupplyRequest) => <SupplyRequestStatus request={r} />} />
          <Column header="Sent" body={(r: SupplyRequest) => <small className="text-color-secondary white-space-nowrap">{formatDue(r.createdAt.slice(0, 10), true)}</small>} />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(r: SupplyRequest) => <SupplyRequestActions request={r} basePath={basePath} onChanged={changed} onError={failed} />}
          />
        </DataTable>
      </SectionCard>

    </>
  );
}

/** A request to supply's status, with a line on what happened (accepted, rejected, cancelled). */
export function SupplyRequestStatus({ request: r }: { request: SupplyRequest }) {
  const note = statusNote(r);
  return (
    <span className="flex flex-column gap-1 align-items-start">
      <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
      {r.offerId && <Tag value="From produce offer" icon="pi pi-shop" severity="secondary" className="white-space-nowrap" />}
      {note && <small className="text-color-secondary line-height-3">{note}</small>}
    </span>
  );
}

/** Withdraw (with a confirm) while a request to supply is pending; View order once it became one. */
export function SupplyRequestActions({
  request: r,
  basePath,
  onChanged,
  onError,
}: {
  request: SupplyRequest;
  basePath: string;
  onChanged: (detail: string) => void;
  onError: (detail: string) => void;
}) {
  const [withdrawing, setWithdrawing] = useState<SupplyRequest | null>(null);
  const [busy, setBusy] = useState(false);

  async function withdraw() {
    if (!withdrawing) return;
    setBusy(true);
    const result = await apiRequest<SupplyRequest>("POST", `/api/supply-requests/${withdrawing.id}/withdraw`);
    setBusy(false);
    if (!result.ok) return onError(result.errors.join(" "));
    setWithdrawing(null);
    onChanged(`Withdrew your request for ${result.data.product}.`);
  }

  return (
    <>
      {r.status === "PENDING" ? (
        <Button type="button" label="Withdraw" icon="pi pi-undo" size="small" text severity="danger" onClick={() => setWithdrawing(r)} />
      ) : r.orderId ? (
        <Link href={`${basePath}/orders/${r.orderId}`}>
          <Button type="button" label="View order" icon="pi pi-box" size="small" text />
        </Link>
      ) : null}
      {withdrawing && (
        <Dialog
          visible
          modal
          draggable={false}
          style={{ width: "28rem" }}
          breakpoints={{ "640px": "95vw" }}
          header="Withdraw this request?"
          onHide={() => !busy && setWithdrawing(null)}
          footer={
            <div className="flex justify-content-end gap-2">
              <Button type="button" label="Keep it" severity="secondary" outlined onClick={() => setWithdrawing(null)} disabled={busy} autoFocus />
              <Button type="button" label={busy ? "Withdrawing…" : "Yes, withdraw"} severity="danger" onClick={withdraw} loading={busy} />
            </div>
          }
        >
          <p className="m-0 line-height-3">
            Your offer of {formatQty(withdrawing.quantity)} {withdrawing.unit} of {withdrawing.product} to the {party(withdrawing)}{" "}
            {withdrawing.buyer.firstName} {withdrawing.buyer.lastName} will be withdrawn. You can send a new request from the market while the post is open.
          </p>
        </Dialog>
      )}
    </>
  );
}
