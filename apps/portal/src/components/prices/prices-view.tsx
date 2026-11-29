"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Calendar } from "primereact/calendar";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import { formatLkr, type Product, type ProductPrice } from "@/lib/types";
import { toIsoDate } from "../consumption/period-dates";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { PriceDialog } from "./price-dialog";

const ALL = "__all";
const SOURCE_LABELS: Record<ProductPrice["source"], string> = { CONSUMPTION: "From consumption", MANUAL: "Manual" };

/** "Sun, 29 Nov 2026" */
const formatDay = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

interface DayGroup {
  key: string;
  date: string;
  prices: ProductPrice[];
  /** Prices higher / lower than the product's previous logged price. */
  up: number;
  down: number;
  manual: number;
}

const DAYS_PER_PAGE = 10;

type Modal = { kind: "price"; price?: ProductPrice } | { kind: "delete"; price: ProductPrice } | { kind: "export" } | null;

/** Price log grouped by day, newest first. Rows come from the server page; after a change we router.refresh(). */
export function PricesView({ prices, products }: { prices: ProductPrice[]; products: Product[] }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState<string>(ALL);
  const [range, setRange] = useState<(Date | null)[] | null>(null);

  function done(message: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  const productOptions = useMemo(
    () => [
      { label: "All products", value: ALL },
      ...[...products].sort((a, b) => a.name.localeCompare(b.name)).map((p) => ({ label: p.name, value: p.id })),
    ],
    [products],
  );

  /** Each price's previous logged price for the same product and unit, to show the day-to-day change. */
  const previous = useMemo(() => {
    const byProduct = new Map<string, ProductPrice[]>();
    for (const p of prices) {
      const key = `${p.productId}:${p.unit}`;
      const list = byProduct.get(key);
      if (list) list.push(p);
      else byProduct.set(key, [p]);
    }
    const prev = new Map<string, number>();
    for (const list of byProduct.values()) {
      list.sort((a, b) => a.date.localeCompare(b.date));
      list.forEach((p, i) => i > 0 && prev.set(p.id, list[i - 1].unitPrice));
    }
    return prev;
  }, [prices]);

  const [from, to] = [range?.[0] ? toIsoDate(range[0]) : null, range?.[1] ? toIsoDate(range[1]) : range?.[0] ? toIsoDate(range[0]) : null];

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prices.filter(
      (p) =>
        (productFilter === ALL || p.productId === productFilter) &&
        (!from || p.date >= from) &&
        (!to || p.date <= to) &&
        (!q || p.product.toLowerCase().includes(q) || (p.category ?? "").toLowerCase().includes(q)),
    );
  }, [prices, search, productFilter, from, to]);

  const filtered = !!search.trim() || productFilter !== ALL || !!from;
  /** One group per day, newest first; `visible` is already newest-first from the API. */
  const days = useMemo(() => {
    const groups = new Map<string, DayGroup>();
    for (const p of visible) {
      const g = groups.get(p.date) ?? { key: p.date, date: p.date, prices: [], up: 0, down: 0, manual: 0 };
      g.prices.push(p);
      const prev = previous.get(p.id);
      if (prev !== undefined && p.unitPrice > prev) g.up++;
      if (prev !== undefined && p.unitPrice < prev) g.down++;
      if (p.source === "MANUAL") g.manual++;
      groups.set(p.date, g);
    }
    return [...groups.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [visible, previous]);
  const dayCount = days.length;

  function exportPrices(format: ExportFormat) {
    const filter = [
      search.trim() && `Search: "${search.trim()}"`,
      productFilter !== ALL && `Product: ${products.find((p) => p.id === productFilter)?.name}`,
      from && `Dates: ${from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to!)}`}`,
    ].filter(Boolean);
    return exportData(format, {
      filename: `agrisync-prices-${fileDate()}`,
      title: "Unit prices",
      subtitle: [`${visible.length} prices over ${dayCount} days${filter.length ? ` · ${filter.join(" · ")}` : ""}`, generatedAt()],
      sheetName: "Prices",
      rows: visible,
      columns: [
        { header: "Date", csvHeader: "date", value: (p) => p.date, width: 12 },
        { header: "Product", csvHeader: "product", value: (p) => p.product, width: 30 },
        { header: "Category", csvHeader: "category", value: (p) => p.category ?? "", width: 20 },
        { header: "Unit", csvHeader: "unit", value: (p) => p.unit, width: 8 },
        { header: "Unit price", csvHeader: "unit_price", value: (p) => p.unitPrice, type: "money", width: 14 },
        { header: "Source", csvHeader: "source", value: (p) => SOURCE_LABELS[p.source], width: 18 },
      ],
    });
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Price log"
        actions={
          <>
            <Button type="button" label="Download" icon="pi pi-download" outlined onClick={() => setModal({ kind: "export" })} />
            <Button type="button" label="Add price" icon="pi pi-plus" onClick={() => setModal({ kind: "price" })} />
          </>
        }
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          Saving daily consumption logs that day&apos;s unit price for you (total spent ÷ quantity). Add or edit a price
          here to keep it as you set it; your consumption records don&apos;t change.
        </p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products or categories"
              aria-label="Search products or categories"
              className="w-full"
            />
          </IconField>
          <Dropdown
            value={productFilter}
            options={productOptions}
            filter={products.length > 8}
            emptyFilterMessage="No matching products"
            onChange={(e) => setProductFilter(e.value as string)}
            aria-label="Filter by product"
            style={{ minWidth: "12rem" }}
          />
          <Calendar
            value={range as Date[] | null}
            onChange={(e) => setRange((e.value as (Date | null)[] | null) ?? null)}
            selectionMode="range"
            readOnlyInput
            showIcon
            showButtonBar
            dateFormat="dd M yy"
            placeholder="All dates"
            maxDate={new Date()}
            aria-label="Filter by date range"
            style={{ minWidth: "15rem" }}
          />
        </div>
        <DayGroupsTable
          groups={days}
          previous={previous}
          emptyMessage={
            prices.length
              ? "No prices match your filters."
              : "No prices yet. Record daily consumption, or use “Add price” to log one."
          }
          onEdit={(p) => setModal({ kind: "price", price: p })}
          onDelete={(p) => setModal({ kind: "delete", price: p })}
        />
      </SectionCard>

      {modal?.kind === "export" && (
        <ExportDialog
          title="Download prices"
          rowCount={visible.length}
          noun="prices"
          onExport={exportPrices}
          onClose={() => setModal(null)}
        >
          {filtered && (
            <small className="text-color-secondary">Only the prices matching your current filters are included.</small>
          )}
        </ExportDialog>
      )}
      {modal?.kind === "price" && (
        <PriceDialog
          price={modal.price}
          products={products}
          onClose={() => setModal(null)}
          onSaved={(p) =>
            done(
              modal.price
                ? `Saved the price of ${p.product} on ${formatDay(p.date)}.`
                : `Added a price for ${p.product} on ${formatDay(p.date)}.`,
            )
          }
        />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header="Delete this price?"
          confirmLabel="Yes, delete price"
          summary={[
            { label: "Product", value: modal.price.product },
            { label: "Day", value: formatDay(modal.price.date) },
            { label: "Unit price", value: `${formatLkr(modal.price.unitPrice)} / ${modal.price.unit}` },
            { label: "Source", value: SOURCE_LABELS[modal.price.source] },
          ]}
          note={
            modal.price.source === "CONSUMPTION"
              ? "This can't be undone. Your consumption records stay; if you change that day's consumption later, its price is logged again."
              : "This can't be undone. Your consumption records stay the same."
          }
          endpoint={`/api/prices/${modal.price.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the price of ${modal.price.product} on ${formatDay(modal.price.date)}.`)}
        >
          You&apos;re about to permanently remove this price from your log:
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

/**
 * One expandable row per day; expanding it lists that day's prices. Every day starts expanded: we track the
 * days the user collapsed, so days that appear later (new prices, filter changes) are expanded too.
 */
function DayGroupsTable({
  groups,
  previous,
  emptyMessage,
  onEdit,
  onDelete,
}: {
  groups: DayGroup[];
  previous: Map<string, number>;
  emptyMessage: string;
  onEdit: (p: ProductPrice) => void;
  onDelete: (p: ProductPrice) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const expanded: DataTableExpandedRows = Object.fromEntries(
    groups.filter((g) => !collapsed.has(g.key)).map((g) => [g.key, true]),
  );
  const allExpanded = groups.every((g) => !collapsed.has(g.key));

  const toggle = (g: DayGroup) =>
    setCollapsed((c) => {
      const next = new Set(c);
      if (next.has(g.key)) next.delete(g.key);
      else next.add(g.key);
      return next;
    });

  return (
    <>
      {groups.length > 0 && (
        <div className="flex justify-content-end px-4 pb-2">
          <Button
            type="button"
            text
            size="small"
            icon={allExpanded ? "pi pi-angle-double-up" : "pi pi-angle-double-down"}
            label={allExpanded ? "Collapse all" : "Expand all"}
            onClick={() => setCollapsed(allExpanded ? new Set(groups.map((g) => g.key)) : new Set())}
          />
        </div>
      )}
      <DataTable
        value={groups}
        dataKey="key"
        size="small"
        className="app-table app-period-table"
        emptyMessage={emptyMessage}
        paginator={groups.length > DAYS_PER_PAGE}
        rows={DAYS_PER_PAGE}
        expandedRows={expanded}
        onRowToggle={(e) => {
          const open = e.data as DataTableExpandedRows;
          setCollapsed(new Set(groups.filter((g) => !open[g.key]).map((g) => g.key)));
        }}
        onRowClick={(e) => toggle(e.data as DayGroup)}
        rowExpansionTemplate={(g: DayGroup) => <DayDetail group={g} previous={previous} onEdit={onEdit} onDelete={onDelete} />}
      >
        <Column expander style={{ width: "3.5rem" }} />
        <Column header="Day" field="date" body={(g: DayGroup) => formatDay(g.date)} className="font-medium" />
        <Column
          header="Products"
          body={(g: DayGroup) => <Tag value={String(g.prices.length)} severity="secondary" rounded />}
        />
        <Column
          header="Price changes"
          body={(g: DayGroup) =>
            g.up || g.down ? (
              <span className="flex align-items-center gap-3">
                {g.up > 0 && (
                  <span className="app-price-up flex align-items-center gap-1" title={`${g.up} went up`}>
                    <i className="pi pi-arrow-up" style={{ fontSize: "0.75rem" }} aria-hidden />
                    {g.up} up
                  </span>
                )}
                {g.down > 0 && (
                  <span className="app-price-down flex align-items-center gap-1" title={`${g.down} went down`}>
                    <i className="pi pi-arrow-down" style={{ fontSize: "0.75rem" }} aria-hidden />
                    {g.down} down
                  </span>
                )}
              </span>
            ) : (
              <span className="text-color-secondary">No change</span>
            )
          }
        />
        <Column
          header="Manual prices"
          body={(g: DayGroup) =>
            g.manual ? <Tag value={String(g.manual)} severity="info" rounded /> : <span className="text-color-secondary">—</span>
          }
        />
      </DataTable>
    </>
  );
}

/** The prices logged on one day. */
function DayDetail({
  group,
  previous,
  onEdit,
  onDelete,
}: {
  group: DayGroup;
  previous: Map<string, number>;
  onEdit: (p: ProductPrice) => void;
  onDelete: (p: ProductPrice) => void;
}) {
  return (
    <div className="app-period-detail">
      <DataTable value={group.prices} dataKey="id" size="small" className="app-table">
        <Column header="Product" field="product" sortable className="font-medium" />
        <Column
          header="Category"
          field="category"
          sortable
          body={(p: ProductPrice) =>
            p.category ? <Tag value={p.category} severity="success" /> : <span className="text-color-secondary">Uncategorized</span>
          }
        />
        <Column
          header="Unit price"
          field="unitPrice"
          sortable
          body={(p: ProductPrice) => (
            <span>
              <strong>{formatLkr(p.unitPrice)}</strong> <span className="text-color-secondary">/ {p.unit}</span>
            </span>
          )}
        />
        <Column header="Change" body={(p: ProductPrice) => <PriceChange current={p.unitPrice} previous={previous.get(p.id)} />} />
        <Column
          header="Source"
          field="source"
          sortable
          body={(p: ProductPrice) => <Tag value={SOURCE_LABELS[p.source]} severity={p.source === "MANUAL" ? "info" : "secondary"} />}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(p: ProductPrice) => (
            <div className="flex justify-content-end gap-2">
              <Button
                type="button"
                icon="pi pi-pencil"
                rounded
                text
                aria-label={`Edit price of ${p.product} on ${formatDay(p.date)}`}
                tooltip="Edit"
                tooltipOptions={{ position: "top" }}
                onClick={() => onEdit(p)}
              />
              <Button
                type="button"
                icon="pi pi-trash"
                rounded
                text
                severity="danger"
                aria-label={`Delete price of ${p.product} on ${formatDay(p.date)}`}
                tooltip="Delete"
                tooltipOptions={{ position: "top" }}
                onClick={() => onDelete(p)}
              />
            </div>
          )}
        />
      </DataTable>
    </div>
  );
}

/** Up/down change against the product's previous logged price. */
function PriceChange({ current, previous }: { current: number; previous: number | undefined }) {
  if (previous === undefined) return <span className="text-color-secondary">—</span>;
  const diff = Math.round((current - previous) * 100) / 100;
  if (diff === 0) return <span className="text-color-secondary">No change</span>;
  const pct = previous > 0 ? ` (${diff > 0 ? "+" : ""}${((diff / previous) * 100).toFixed(1)}%)` : "";
  return (
    <span className={`flex align-items-center gap-1 ${diff > 0 ? "app-price-up" : "app-price-down"}`}>
      <i className={`pi ${diff > 0 ? "pi-arrow-up" : "pi-arrow-down"}`} style={{ fontSize: "0.75rem" }} aria-hidden />
      {formatLkr(Math.abs(diff))}
      {pct}
    </span>
  );
}
