"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { usePagination } from "@/lib/pagination";
import { type Demand, formatLkr, PERIOD_LABELS, type SupplyRequest } from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { SellerDetailsDialog } from "../suppliers/seller-details-dialog";
import { REQUEST_STATUS_ICONS, REQUEST_STATUS_LABELS, REQUEST_STATUS_SEVERITY, requestTotal } from "../supply-requests/request-utils";
import { formatDue, formatQty, remainingOf, STATUS_LABELS, STATUS_SEVERITY } from "./demand-utils";

type Review = (r: SupplyRequest, d: Demand, mode: "accept" | "reject") => void;

/** Pending first (they need a decision), then newest. */
const byPriority = (a: SupplyRequest, b: SupplyRequest) =>
  Number(b.status === "PENDING") - Number(a.status === "PENDING") || b.createdAt.localeCompare(a.createdAt);

/** One expandable row per demand that has requests; rows with pending requests start expanded. */
export function RequestTable({
  demands,
  requestsByDemand,
  filterKey,
  emptyMessage,
  onReview,
}: {
  demands: Demand[];
  requestsByDemand: Map<string, SupplyRequest[]>;
  filterKey: string;
  emptyMessage: string;
  onReview: Review;
}) {
  const pendingOf = (d: Demand) => (requestsByDemand.get(d.id) ?? []).filter((r) => r.status === "PENDING");
  const [expanded, setExpanded] = useState<DataTableExpandedRows>(() =>
    Object.fromEntries(demands.filter((d) => pendingOf(d).length).map((d) => [d.id, true])),
  );
  const paging = usePagination(demands.length, filterKey);
  const toggle = (d: Demand) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[d.id]) delete next[d.id];
      else next[d.id] = true;
      return next;
    });

  return (
    <DataTable
      value={demands}
      dataKey="id"
      size="small"
      className="app-table app-period-table"
      emptyMessage={emptyMessage}
      {...paging}
      expandedRows={expanded}
      onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
      onRowClick={(e) => toggle(e.data as Demand)}
      rowExpansionTemplate={(d: Demand) => <RequestDetail demand={d} requests={requestsByDemand.get(d.id) ?? []} onReview={onReview} />}
    >
      <Column expander style={{ width: "3.5rem" }} />
      <Column
        header="Period"
        body={(d: Demand) => (
          <span className="flex flex-column gap-1">
            <span className="font-medium white-space-nowrap">{formatPeriod(d)}</span>
            <small className="text-color-secondary">{PERIOD_LABELS[d.period]}</small>
          </span>
        )}
      />
      <Column
        header="Product"
        body={(d: Demand) => (
          <span className="flex flex-column gap-1">
            <span className="font-medium">{d.product}</span>
            <small className="text-color-secondary">{d.category ?? "Uncategorized"}</small>
          </span>
        )}
      />
      <Column
        header="Requests"
        body={(d: Demand) => {
          const all = requestsByDemand.get(d.id) ?? [];
          const pending = pendingOf(d);
          return (
            <span className="flex flex-column gap-1 align-items-start">
              {pending.length ? (
                <Tag value={`${pending.length} awaiting review`} icon="pi pi-clock" severity="warning" />
              ) : (
                <span className="text-color-secondary">None waiting</span>
              )}
              <small className="text-color-secondary">
                {all.length} in total
                {pending.length > 0 && ` · ${formatQty(pending.reduce((n, r) => n + r.quantity, 0))} ${d.unit} offered`}
              </small>
            </span>
          );
        }}
      />
      <Column
        header="Not arranged"
        body={(d: Demand) => {
          const left = remainingOf(d.quantity, d.committed);
          return left > 0 ? (
            <span className="white-space-nowrap">
              {formatQty(left)} {d.unit}
            </span>
          ) : (
            <span className="text-color-secondary">—</span>
          );
        }}
      />
      <Column header="Status" body={(d: Demand) => <Tag value={STATUS_LABELS[d.status]} severity={STATUS_SEVERITY[d.status]} />} />
    </DataTable>
  );
}

/** A demand's requests, grouped by portion for portioned demands. */
function RequestDetail({ demand, requests, onReview }: { demand: Demand; requests: SupplyRequest[]; onReview: Review }) {
  const sorted = [...requests].sort(byPriority);
  const qty = (n: number) => `${formatQty(n)} ${demand.unit}`;

  if (demand.fulfillment !== "PORTIONS") {
    return (
      <div className="app-period-detail">
        <RequestList demand={demand} requests={sorted} onReview={onReview} />
      </div>
    );
  }

  // Match by portion id, then by day (portions can be re-created when the demand is edited).
  const used = new Set<string>();
  const groups = demand.portions.map((p) => {
    const items = sorted.filter((r) => !used.has(r.id) && (r.portionId === p.id || r.portionDueDate === p.dueDate));
    items.forEach((r) => used.add(r.id));
    return { portion: p, items };
  });
  const other = sorted.filter((r) => !used.has(r.id));

  return (
    <div className="app-period-detail flex flex-column gap-3">
      {groups
        .filter((g) => g.items.length)
        .map(({ portion: p, items }) => {
          const left = remainingOf(p.quantity, p.committed);
          return (
            <section key={p.id} className="flex flex-column gap-2">
              <header className="flex flex-wrap align-items-center gap-2">
                <i className="pi pi-calendar text-color-secondary" />
                <strong>Portion due {formatDue(p.dueDate, true)}</strong>
                <span className="text-color-secondary">
                  · {qty(p.quantity)} · {left > 0 ? `${qty(left)} not arranged` : "fully arranged"}
                </span>
              </header>
              <RequestList demand={demand} requests={items} onReview={onReview} />
            </section>
          );
        })}
      {other.length > 0 && (
        <section className="flex flex-column gap-2">
          <header className="flex align-items-center gap-2">
            <i className="pi pi-exclamation-circle text-color-secondary" />
            <strong>Portion no longer in this demand</strong>
          </header>
          <RequestList demand={demand} requests={other} onReview={onReview} />
        </section>
      )}
    </div>
  );
}

function RequestList({ demand, requests, onReview }: { demand: Demand; requests: SupplyRequest[]; onReview: Review }) {
  const [viewingSeller, setViewingSeller] = useState<string | null>(null);
  return (
    <>
      <DataTable value={requests} dataKey="id" size="small" className="app-table" rowClassName={(r: SupplyRequest) => (r.status === "PENDING" ? "" : "opacity-70")}>
        <Column
          header="From"
          body={(r: SupplyRequest) => (
            <span className="flex flex-column gap-1">
              <span className="flex align-items-center gap-1">
                <span className="font-medium">
                  {r.seller.firstName} {r.seller.lastName}
                </span>
                <Button
                  type="button"
                  icon="pi pi-id-card"
                  size="small"
                  text
                  rounded
                  className="p-0 w-2rem h-2rem"
                  aria-label={`View ${r.seller.firstName} ${r.seller.lastName}'s details`}
                  tooltip={r.requesterRole === "SUPPLIER" ? "Supplier details" : r.requesterRole === "BUYER" ? "Buyer details" : "Seller details"}
                  tooltipOptions={{ position: "top" }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setViewingSeller(r.sellerId);
                  }}
                />
              </span>
              <span className="flex align-items-center gap-2 flex-wrap">
                <Tag
                  value={r.requesterRole === "SUPPLIER" ? "Supplier · direct" : r.requesterRole === "BUYER" ? "Buyer · extra stock" : "Seller"}
                  severity={r.requesterRole === "SELLER" ? "info" : "warning"}
                  rounded
                  className="text-xs"
                />
                <small className="text-color-secondary white-space-nowrap">Sent {formatDue(r.createdAt.slice(0, 10))}</small>
              </span>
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
        <Column
          header="Message"
          body={(r: SupplyRequest) => (r.notes ? <span className="line-height-3">{r.notes}</span> : <span className="text-color-secondary">—</span>)}
        />
        <Column
          header="Status"
          body={(r: SupplyRequest) => (
            <span className="flex flex-column gap-1 align-items-start">
              <Tag value={REQUEST_STATUS_LABELS[r.status]} icon={REQUEST_STATUS_ICONS[r.status]} severity={REQUEST_STATUS_SEVERITY[r.status]} className="white-space-nowrap" />
              {r.offerId && <Tag value="From produce offer" icon="pi pi-shop" severity="secondary" className="white-space-nowrap" />}
              {r.status === "PENDING" && r.overCommits && (
                <small className="flex align-items-center gap-1 white-space-nowrap" style={{ color: "var(--orange-600)" }} title="Accepting it would go over what isn't arranged with a supplier yet">
                  <i className="pi pi-exclamation-triangle text-xs" /> Over what&apos;s left
                </small>
              )}
              {r.status === "ACCEPTED" && <small className="text-color-secondary">In the Supply tab</small>}
              {r.status === "REJECTED" && r.rejectReason && <small className="text-color-secondary">“{r.rejectReason}”</small>}
            </span>
          )}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: SupplyRequest) =>
            r.status !== "PENDING" ? null : (
              <div className="flex justify-content-end gap-2 flex-nowrap">
                <Button
                  type="button"
                  label="Accept"
                  icon="pi pi-check"
                  size="small"
                  severity="success"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReview(r, demand, "accept");
                  }}
                />
                <Button
                  type="button"
                  label="Reject"
                  icon="pi pi-times"
                  size="small"
                  severity="danger"
                  outlined
                  onClick={(e) => {
                    e.stopPropagation();
                    onReview(r, demand, "reject");
                  }}
                />
              </div>
            )
          }
        />
      </DataTable>
      {viewingSeller && <SellerDetailsDialog sellerId={viewingSeller} onClose={() => setViewingSeller(null)} />}
    </>
  );
}
