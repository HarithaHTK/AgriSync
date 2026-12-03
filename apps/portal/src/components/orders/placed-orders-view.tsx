"use client";

import { ImportedTag } from "../imported-tag";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { usePagination } from "@/lib/pagination";
import { formatLkr, type OfferRequest, type SellerOrder } from "@/lib/types";
import { OfferDialog } from "../offers/offer-dialog";
import { POSTER_LABEL, qtyOf, requestTotal } from "../offers/offer-utils";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { PIECE_STATUS_LABELS, PIECE_STATUS_SEVERITY } from "./order-utils";

type PurposeFilter = "ALL" | "ORDER" | "STOCK";
const PURPOSE_FILTER: { label: string; value: PurposeFilter }[] = [
  { label: "All", value: "ALL" },
  { label: "For orders", value: "ORDER" },
  { label: "For my stock", value: "STOCK" },
];

/** Still needs something from the seller: an order piece not received or cancelled yet, or stock not listed yet. */
export const isPlacedOpen = (r: OfferRequest) =>
  !r.imported && (r.purpose === "STOCK" ? !r.stockOfferId : r.pieceStatus === "PENDING" || r.pieceStatus === "CONFIRMED");

/**
 * Orders a seller or supplier placed: their accepted requests on sellers' stock and suppliers' produce. For an order,
 * the purchase is a supplier piece on that order (tracked there); for their stock, it's theirs to list under My stocks.
 */
export function PlacedOrdersView({
  placed,
  orders,
  basePath,
  extraActions,
}: {
  placed: OfferRequest[];
  orders: SellerOrder[];
  /** "/seller" or "/supplier". */
  basePath: string;
  /** More buttons beside this card's own (e.g. Download / Upload). */
  extraActions?: ReactNode;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [search, setSearch] = useState("");
  const [purpose, setPurpose] = useState<PurposeFilter>("ALL");
  const [listing, setListing] = useState<OfferRequest | null>(null);
  const orderById = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return placed.filter(
      (r) =>
        (purpose === "ALL" || r.purpose === purpose) &&
        (!q || r.product.toLowerCase().includes(q) || `${r.poster.firstName} ${r.poster.lastName}`.toLowerCase().includes(q)),
    );
  }, [placed, search, purpose]);
  const paging = usePagination(visible.length, [search.trim(), purpose].join("|"));
  const openCount = placed.filter(isPlacedOpen).length;

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title={<span>Orders placed by me {openCount > 0 && <Tag value={`${openCount} open`} severity="info" rounded className="ml-2" />}</span>}
        actions={
          <>
            {extraActions}
            <Link href={`${basePath}/feed?tab=sellers`}>
              <Button type="button" label="Browse market" icon="pi pi-shop" outlined size="small" />
            </Link>
          </>
        }
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          Stock you bought from sellers and suppliers in the Market. Bought for an order, it&apos;s a supplier on that order: track it
          there. Bought for your own stock, list it under My stocks to sell it on.
        </p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products or sellers" aria-label="Search" className="w-full" />
          </IconField>
          <SelectButton value={purpose} options={PURPOSE_FILTER} allowEmpty={false} onChange={(e) => setPurpose(e.value as PurposeFilter)} aria-label="Filter by purpose" />
        </div>
        <DataTable
          value={visible}
          dataKey="id"
          size="small"
          className="app-table"
          emptyMessage={
            placed.length ? "No orders match your filters." : "Nothing yet. Requests you send on other sellers' stock or suppliers' produce appear here once accepted."
          }
          {...paging}
        >
          <Column
            header="Product"
            body={(r: OfferRequest) => (
              <span className="flex flex-column gap-1 align-items-start">
                <span className="flex align-items-center gap-2">
                  <span className="font-medium">{r.product}</span>
                  {r.imported && <ImportedTag />}
                </span>
                <small className="text-color-secondary">
                  from {r.poster.firstName} {r.poster.lastName}
                  {!r.imported && ` (${POSTER_LABEL[r.posterRole].toLowerCase()})`}
                </small>
              </span>
            )}
          />
          <Column
            header="For"
            body={(r: OfferRequest) => {
              if (r.purpose === "STOCK") {
                return (
                  <span className="flex align-items-center gap-2 white-space-nowrap">
                    <i className="pi pi-warehouse text-color-secondary" /> My stock
                  </span>
                );
              }
              const o = r.orderId ? orderById.get(r.orderId) : undefined;
              return o ? (
                <span className="flex flex-column gap-1">
                  <Link href={`${basePath}/orders/${o.id}`} className="text-primary no-underline">
                    <i className="pi pi-box text-xs mr-1" />
                    {o.product}
                  </Link>
                  <small className="text-color-secondary">
                    for {o.buyer.firstName} {o.buyer.lastName} · deliver {formatDue(o.date)}
                  </small>
                </span>
              ) : (
                <span className="text-color-secondary">An order (removed)</span>
              );
            }}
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
            body={(r: OfferRequest) =>
              r.purpose === "STOCK" ? (
                r.stockOfferId ? (
                  <Tag value="Listed in My stocks" icon="pi pi-megaphone" severity="success" className="white-space-nowrap" />
                ) : (
                  <Tag value="Bought for stock" icon="pi pi-warehouse" severity="info" className="white-space-nowrap" />
                )
              ) : r.pieceStatus ? (
                <Tag value={PIECE_STATUS_LABELS[r.pieceStatus]} severity={PIECE_STATUS_SEVERITY[r.pieceStatus]} className="white-space-nowrap" />
              ) : (
                <span className="text-color-secondary">Removed from the order</span>
              )
            }
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(r: OfferRequest) =>
              r.imported ? null : r.purpose === "STOCK" ? (
                r.stockOfferId ? (
                  <Link href={`${basePath}/produce`}>
                    <Button type="button" label="My stocks" icon="pi pi-angle-right" iconPos="right" size="small" text />
                  </Link>
                ) : (
                  <Button type="button" label="List as my stock" icon="pi pi-megaphone" size="small" outlined onClick={() => setListing(r)} />
                )
              ) : r.orderId && orderById.has(r.orderId) ? (
                <Link href={`${basePath}/orders/${r.orderId}`}>
                  <Button type="button" label="View order" icon="pi pi-angle-right" iconPos="right" size="small" text />
                </Link>
              ) : null
            }
          />
        </DataTable>
      </SectionCard>

      {listing && (
        <OfferDialog
          fromRequest={listing}
          onClose={() => setListing(null)}
          onSaved={(o) => {
            setListing(null);
            toast.current?.show({ severity: "success", summary: "Listed", detail: `Listed ${qtyOf(o.unit)(o.quantity)} of ${o.product} in My stocks. Add it to the market from there when you're ready.`, life: 5000 });
            router.refresh();
          }}
        />
      )}
    </>
  );
}
