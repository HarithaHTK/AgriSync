"use client";

import { PLAN_RISK_TAG } from "../offers/offer-utils";
import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { formatLkr, PERIOD_LABELS, type SellerOrder } from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { AssignProgress } from "./assign-progress";
import { buyerProblem, ORDER_STATUS_ICONS, ORDER_STATUS_LABELS, ORDER_STATUS_SEVERITY, ORDER_STATUSES } from "./order-utils";

const ALL = "__all";
const OPEN = "__open";
const STATUS_FILTER = [
  { label: "Open orders", value: OPEN },
  { label: "Any status", value: ALL },
  ...ORDER_STATUSES.map((s) => ({ label: ORDER_STATUS_LABELS[s], value: s })),
];

/** Orders with a status filter and search; each links to its page (sellers manage suppliers there). */
export function OrdersView({
  orders,
  basePath,
  canSplit,
  title = "Orders",
  onNewOrder,
}: {
  orders: SellerOrder[];
  /** Sellers: add an off-market order. */
  onNewOrder?: () => void;
  title?: string;
  /** "/dashboard" (buyers), "/seller" or "/supplier". */
  basePath: string;
  /** Sellers split orders across suppliers; suppliers fill them themselves. */
  canSplit: boolean;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>(OPEN);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(
      (o) =>
        (statusFilter === ALL ||
          (statusFilter === OPEN ? o.status === "IN_PROGRESS" || o.status === "READY" : o.status === statusFilter)) &&
        (!q || o.product.toLowerCase().includes(q) || o.buyerName.toLowerCase().includes(q)),
    );
  }, [orders, search, statusFilter]);
  const filterKey = [search.trim(), statusFilter].join("|");
  const paging = usePagination(visible.length, filterKey);
  const openCount = orders.filter((o) => o.status === "IN_PROGRESS" || o.status === "READY").length;

  return (
    <SectionCard
      title={<span>{title} {openCount > 0 && <Tag value={`${openCount} open`} severity="info" rounded className="ml-2" />}</span>}
      actions={
        <>
          <Link href={`${basePath}/requests`}>
            <Button type="button" label="My requests" icon="pi pi-send" outlined size="small" />
          </Link>
          {onNewOrder && <Button type="button" label="New order" icon="pi pi-plus" size="small" onClick={onNewOrder} />}
        </>
      }
      flush
    >
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
        {canSplit && basePath === "/supplier" ? (
          <>
            When a buyer accepts your direct request it becomes an order here. Can&apos;t grow it all yourself? Open it to split it across
            other suppliers (or add the rest to the market for suppliers), track what you&apos;ve received, and mark it delivered.
            Delivering also marks it delivered in the buyer&apos;s records. Parts of sellers&apos; and other suppliers&apos; orders you supply
            are listed in My requests.
          </>
        ) : canSplit ? (
          <>
            When a buyer accepts your request on the market it becomes an order here; orders you agree outside the market, add with New
            order. Open one to fill it from your stock or smaller suppliers (or add the rest to the market for suppliers), track what
            you&apos;ve received, and mark it delivered. For market orders, delivering also marks it delivered in the buyer&apos;s records.
          </>
        ) : basePath === "/dashboard" ? (
          <>
            Extra stock you&apos;ve sold to other buyers: when a buyer accepts your request, or you accept theirs on your produce, it becomes an
            order here. Mark it ready and then delivered; delivering also marks it delivered in their records. Parts of sellers&apos; and
            suppliers&apos; orders you supply are listed in My requests.
          </>
        ) : (
          <>
            When a buyer accepts your direct request it becomes an order here. Mark it ready and then delivered; delivering also marks it
            delivered in the buyer&apos;s records. Parts of sellers&apos; orders you supply are listed in My requests.
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products or buyers" aria-label="Search" className="w-full" />
        </IconField>
        <Dropdown value={statusFilter} options={STATUS_FILTER} onChange={(e) => setStatusFilter(e.value as string)} aria-label="Filter by status" style={{ minWidth: "11rem" }} />
      </div>
      <DataTable
        value={visible}
        dataKey="id"
        size="small"
        className="app-table"
        emptyMessage={orders.length ? "No orders match your filters." : "No orders yet. They appear here when a buyer accepts one of your requests."}
        {...paging}
      >
        <Column
          header="Product"
          body={(o: SellerOrder) => (
            <span className="flex flex-column gap-1">
              <Link href={`${basePath}/orders/${o.id}`} className="font-medium text-primary no-underline">
                {o.product}
              </Link>
              <small className="text-color-secondary">
                {PERIOD_LABELS[o.period]} · {formatPeriod(o)}
                {o.portionDueDate && ` · portion due ${formatDue(o.portionDueDate)}`}
              </small>
            </span>
          )}
        />
        <Column
          header="Buyer"
          body={(o: SellerOrder) => (
            <span className="flex flex-column gap-1 align-items-start">
              <span>{o.buyerName}</span>
              {o.source === "MANUAL" && <Tag value="Off-market" icon="pi pi-user" severity="secondary" rounded className="text-xs" />}
            </span>
          )}
        />
        <Column
          header="Order"
          body={(o: SellerOrder) => (
            <span className="flex flex-column gap-1">
              <strong className="white-space-nowrap">
                {formatQty(o.quantity)} {o.unit}
              </strong>
              <small className="text-color-secondary white-space-nowrap">{formatLkr(o.revenue)}</small>
            </span>
          )}
        />
        {canSplit && (
          <Column
            header="Suppliers"
            body={(o: SellerOrder) => (
              <span className="flex flex-column gap-1 align-items-start">
                <AssignProgress o={o} />
                {o.pendingRequests > 0 && (
                  <Tag value={`${o.pendingRequests} supplier request${o.pendingRequests === 1 ? "" : "s"}`} icon="pi pi-inbox" severity="warning" rounded />
                )}
              </span>
            )}
          />
        )}
        <Column header="Delivery" body={(o: SellerOrder) => <span className="white-space-nowrap">{formatDue(o.date, true)}</span>} />
        <Column
          header="Status"
          body={(o: SellerOrder) => (
            <span className="flex flex-column gap-1 align-items-start">
              <Tag value={ORDER_STATUS_LABELS[o.status]} icon={ORDER_STATUS_ICONS[o.status]} severity={ORDER_STATUS_SEVERITY[o.status]} className="white-space-nowrap" />
              {buyerProblem(o) && <small className="text-orange-500 line-height-3">{o.buyerPieceStatus ? "Seller cancelled" : "Buyer cancelled"}</small>}
              {o.planRisk && (
                <Tag value={PLAN_RISK_TAG[o.planRisk].label} title={PLAN_RISK_TAG[o.planRisk].title} icon="pi pi-exclamation-triangle" severity="danger" className="white-space-nowrap" />
              )}
            </span>
          )}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(o: SellerOrder) => (
            <Link href={`${basePath}/orders/${o.id}`}>
              <Button type="button" label="Manage" icon="pi pi-angle-right" iconPos="right" size="small" text />
            </Link>
          )}
        />
      </DataTable>
    </SectionCard>
  );
}
