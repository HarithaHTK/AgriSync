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
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import { CONSUMPTION_UNITS, formatLkr, type ImportResult, type Product, type ProductPrice, type Viewer } from "@/lib/types";
import { formatPeriod, toIsoDate } from "../consumption/period-dates";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { CsvImportDialog } from "../csv-import-dialog";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { PriceDialog } from "./price-dialog";
import { type PeriodPriceGroup, type PeriodPriceLine, type RollupPeriod, rollupPrices } from "./price-rollup";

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

const TABS = ["DAILY", "WEEKLY", "MONTHLY"] as const;
type Tab = (typeof TABS)[number];
const TAB_LABELS: Record<Tab, string> = { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly" };
const TAB_HINTS: Record<Tab, string> = {
  DAILY:
    "Saving daily consumption logs that day's unit price for you (total spent ÷ quantity). Add or edit a price here to keep it as you set it; your consumption records don't change.",
  WEEKLY:
    "Each product's average unit price per week (Mon–Sun), from its daily prices, compared with its previous week. Edit prices in the Daily tab.",
  MONTHLY:
    "Each product's average unit price per month, from its daily prices, compared with its previous month. Edit prices in the Daily tab.",
};

const SELLER_DAILY_HINT =
  "The unit prices of your products, day by day. Add a price, edit one, or upload many at once from a CSV; the weekly and monthly tabs average them.";

type Modal =
  | { kind: "price"; price?: ProductPrice }
  | { kind: "delete"; price: ProductPrice }
  | { kind: "export" }
  | { kind: "import" }
  | null;

const PRICE_TEMPLATE = [
  ["date", "product", "unit", "unit_price"],
  ["2026-11-25", "Urea fertilizer", "kg", "150"],
  ["2026-11-25", "Diesel", "L", "350.50"],
  ["2026-11-26", "Urea fertilizer", "", "155"],
];

function importSummary(r: ImportResult) {
  const parts = [`Imported ${r.imported} price${r.imported === 1 ? "" : "s"}`];
  if (r.replaced) parts.push(`replaced ${r.replaced} existing price${r.replaced === 1 ? "" : "s"}`);
  if (r.createdProducts?.length) parts.push(`created ${r.createdProducts.length} new product${r.createdProducts.length === 1 ? "" : "s"}`);
  if (r.skipped) parts.push(`skipped ${r.skipped} rejected row${r.skipped === 1 ? "" : "s"}`);
  return parts.join(", ") + ".";
}

/** Price log grouped by day, newest first. Rows come from the server page; after a change we router.refresh(). */
export function PricesView({
  prices,
  products,
  viewer = "BUYER",
}: {
  prices: ProductPrice[];
  products: Product[];
  /** Sellers and suppliers don't record consumption, so prices are only what they log here or upload. */
  viewer?: Viewer;
}) {
  const seller = viewer !== "BUYER";
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [search, setSearch] = useState("");
  const [productFilter, setProductFilter] = useState<string>(ALL);
  const [range, setRange] = useState<(Date | null)[] | null>(null);
  const [tab, setTab] = useState<Tab>("DAILY");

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
  const filterKey = [search.trim(), productFilter, from, to].join("|");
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

  /** Rollups use every price, so each product's previous period is found even outside the filters. */
  const rollups = useMemo(
    () => ({ WEEKLY: rollupPrices(prices, "WEEKLY"), MONTHLY: rollupPrices(prices, "MONTHLY") }),
    [prices],
  );
  const periodGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const keep = (l: PeriodPriceLine) =>
      (productFilter === ALL || l.productId === productFilter) &&
      (!q || l.product.toLowerCase().includes(q) || (l.category ?? "").toLowerCase().includes(q));
    const narrow = (groups: PeriodPriceGroup[]) =>
      groups
        // A period is shown when it overlaps the chosen dates.
        .filter((g) => (!from || g.periodEnd >= from) && (!to || g.periodStart <= to))
        .map((g) => {
          const lines = g.lines.filter(keep);
          const changed = (dir: 1 | -1) =>
            lines.filter((l) => l.previous !== undefined && Math.sign(l.average - l.previous) === dir).length;
          return { ...g, lines, up: changed(1), down: changed(-1) };
        })
        .filter((g) => g.lines.length > 0);
    return { WEEKLY: narrow(rollups.WEEKLY), MONTHLY: narrow(rollups.MONTHLY) };
  }, [rollups, search, productFilter, from, to]);
  const exportCount = tab === "DAILY" ? visible.length : periodGroups[tab].reduce((n, g) => n + g.lines.length, 0);

  function exportPrices(format: ExportFormat) {
    if (tab !== "DAILY") return exportPeriodPrices(format, tab);
    const filter = filterSummary();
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

  function filterSummary() {
    return [
      search.trim() && `Search: "${search.trim()}"`,
      productFilter !== ALL && `Product: ${products.find((p) => p.id === productFilter)?.name}`,
      from && `Dates: ${from === to ? formatDay(from) : `${formatDay(from)} – ${formatDay(to!)}`}`,
    ].filter(Boolean);
  }

  function exportPeriodPrices(format: ExportFormat, period: RollupPeriod) {
    const groups = periodGroups[period];
    const rows = [...groups].reverse().flatMap((group) => group.lines.map((line) => ({ group, line })));
    const noun = period === "WEEKLY" ? "weeks" : "months";
    const filter = filterSummary();
    return exportData(format, {
      filename: `agrisync-${period === "WEEKLY" ? "weekly" : "monthly"}-prices-${fileDate()}`,
      title: `${TAB_LABELS[period]} average unit prices`,
      subtitle: [`${rows.length} averages over ${groups.length} ${noun}${filter.length ? ` · ${filter.join(" · ")}` : ""}`, generatedAt()],
      sheetName: `${TAB_LABELS[period]} prices`,
      rows,
      columns: [
        { header: period === "WEEKLY" ? "Week" : "Month", csvHeader: "period", value: (r) => formatPeriod(r.group), width: 18 },
        { header: "Start", csvHeader: "period_start", value: (r) => r.group.periodStart, width: 12 },
        { header: "End", csvHeader: "period_end", value: (r) => r.group.periodEnd, width: 12 },
        { header: "Product", csvHeader: "product", value: (r) => r.line.product, width: 28 },
        { header: "Category", csvHeader: "category", value: (r) => r.line.category ?? "", width: 18 },
        { header: "Unit", csvHeader: "unit", value: (r) => r.line.unit, width: 8 },
        { header: "Average price", csvHeader: "average_price", value: (r) => r.line.average, type: "money", width: 14 },
        { header: "Lowest", csvHeader: "min_price", value: (r) => r.line.min, type: "money", width: 12 },
        { header: "Highest", csvHeader: "max_price", value: (r) => r.line.max, type: "money", width: 12 },
        { header: "Days priced", csvHeader: "days", value: (r) => r.line.days, type: "number", width: 11 },
        { header: "Previous average", csvHeader: "previous_average", value: (r) => r.line.previous ?? null, type: "money", width: 16 },
        {
          header: "Change",
          csvHeader: "change",
          value: (r) => (r.line.previous === undefined ? null : Math.round((r.line.average - r.line.previous) * 100) / 100),
          type: "money",
          width: 12,
        },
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
            <Button type="button" label="Import CSV" icon="pi pi-upload" outlined onClick={() => setModal({ kind: "import" })} />
            <Button type="button" label="Add price" icon="pi pi-plus" onClick={() => setModal({ kind: "price" })} />
          </>
        }
        flush
      >
        <TabView
          activeIndex={TABS.indexOf(tab)}
          onTabChange={(e) => setTab(TABS[e.index])}
          className="app-tabs"
          renderActiveOnly
        >
          {TABS.map((t) => (
            <TabPanel
              key={t}
              header={
                <span className="flex align-items-center gap-2">
                  {TAB_LABELS[t]}
                  <Tag
                    value={String(t === "DAILY" ? dayCount : periodGroups[t].length)}
                    severity="secondary"
                    rounded
                  />
                </span>
              }
            />
          ))}
        </TabView>
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{seller && tab === "DAILY" ? SELLER_DAILY_HINT : TAB_HINTS[tab]}</p>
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
        {tab === "DAILY" ? (
          <DayGroupsTable
            groups={days}
            filterKey={filterKey}
            previous={previous}
            emptyMessage={
              prices.length
                ? "No prices match your filters."
                : seller
                  ? "No prices yet. Use “Add price” to log one, or upload a CSV."
                  : "No prices yet. Record daily consumption, or use “Add price” to log one."
            }
            onEdit={(p) => setModal({ kind: "price", price: p })}
            onDelete={(p) => setModal({ kind: "delete", price: p })}
          />
        ) : (
          <PeriodGroupsTable
            key={tab}
            groups={periodGroups[tab]}
            filterKey={filterKey}
            emptyMessage={prices.length ? "No prices match your filters." : "No prices yet."}
          />
        )}
      </SectionCard>

      {modal?.kind === "export" && (
        <ExportDialog
          title={tab === "DAILY" ? "Download prices" : `Download ${TAB_LABELS[tab].toLowerCase()} average prices`}
          rowCount={exportCount}
          noun={tab === "DAILY" ? "prices" : "averages"}
          onExport={exportPrices}
          onClose={() => setModal(null)}
        >
          {filtered && (
            <small className="text-color-secondary">Only the prices matching your current filters are included.</small>
          )}
        </ExportDialog>
      )}
      {modal?.kind === "import" && (
        <CsvImportDialog
          title="Import prices from CSV"
          templateName="prices-template.csv"
          templateRows={PRICE_TEMPLATE}
          previewEndpoint="/api/prices/import/preview"
          importEndpoint="/api/prices/import"
          noun="prices"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>date</strong> (required, YYYY-MM-DD). Future days are rejected.
              </li>
              <li>
                <strong>product</strong> (required). Products you don&apos;t have yet are created for you (uncategorized).
              </li>
              <li>
                <strong>unit</strong>: {CONSUMPTION_UNITS.join(", ")}. Optional for existing products (their default unit
                is used); required for new ones.
              </li>
              <li>
                <strong>unit_price</strong> (required): Rs. per unit, up to 2 decimals.
              </li>
              <li>
                One price per product per day. A day that already has a price is replaced (the preview shows the old
                price), and imported prices are kept as Manual.
              </li>
              <li>Up to 1,000 rows and 1 MB per file.</li>
            </ul>
          }
          onClose={() => setModal(null)}
          onImported={(r) => done(importSummary(r))}
        />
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
            seller
              ? "This can't be undone."
              : modal.price.source === "CONSUMPTION"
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

/** One expandable row per day, collapsed by default; expanding it lists that day's prices. */
function DayGroupsTable({
  groups,
  previous,
  emptyMessage,
  filterKey,
  onEdit,
  onDelete,
}: {
  groups: DayGroup[];
  /** Changes when the filters change, to go back to the first page. */
  filterKey: string;
  previous: Map<string, number>;
  emptyMessage: string;
  onEdit: (p: ProductPrice) => void;
  onDelete: (p: ProductPrice) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const allExpanded = groups.length > 0 && groups.every((g) => expanded[g.key]);
  const paging = usePagination(groups.length, filterKey);

  const toggle = (g: DayGroup) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[g.key]) delete next[g.key];
      else next[g.key] = true;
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
            onClick={() => setExpanded(allExpanded ? {} : Object.fromEntries(groups.map((g) => [g.key, true])))}
          />
        </div>
      )}
      <DataTable
        value={groups}
        dataKey="key"
        size="small"
        className="app-table app-period-table"
        emptyMessage={emptyMessage}
        {...paging}
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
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
          body={(g: DayGroup) => <ChangeCounts up={g.up} down={g.down} />}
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

/** One expandable row per week or month, collapsed by default; expanding it lists each product's average. */
function PeriodGroupsTable({
  groups,
  emptyMessage,
  filterKey,
}: {
  groups: PeriodPriceGroup[];
  emptyMessage: string;
  /** Changes when the filters change, to go back to the first page. */
  filterKey: string;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const allExpanded = groups.length > 0 && groups.every((g) => expanded[g.key]);
  const paging = usePagination(groups.length, filterKey);
  const noun = groups[0]?.period === "MONTHLY" ? "month" : "week";

  const toggle = (g: PeriodPriceGroup) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[g.key]) delete next[g.key];
      else next[g.key] = true;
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
            onClick={() => setExpanded(allExpanded ? {} : Object.fromEntries(groups.map((g) => [g.key, true])))}
          />
        </div>
      )}
      <DataTable
        value={groups}
        dataKey="key"
        size="small"
        className="app-table app-period-table"
        emptyMessage={emptyMessage}
        {...paging}
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        onRowClick={(e) => toggle(e.data as PeriodPriceGroup)}
        rowExpansionTemplate={(g: PeriodPriceGroup) => <PeriodDetail group={g} noun={noun} />}
      >
        <Column expander style={{ width: "3.5rem" }} />
        <Column
          header={noun === "month" ? "Month" : "Week"}
          field="periodStart"
          body={(g: PeriodPriceGroup) => formatPeriod(g)}
          className="font-medium"
        />
        <Column header="Products" body={(g: PeriodPriceGroup) => <Tag value={String(g.lines.length)} severity="secondary" rounded />} />
        <Column header={`Change vs previous ${noun}`} body={(g: PeriodPriceGroup) => <ChangeCounts up={g.up} down={g.down} />} />
      </DataTable>
    </>
  );
}

/** Each product's average price in one week or month. */
function PeriodDetail({ group, noun }: { group: PeriodPriceGroup; noun: string }) {
  return (
    <div className="app-period-detail">
      <DataTable value={group.lines} dataKey="key" size="small" className="app-table">
        <Column header="Product" field="product" sortable className="font-medium" />
        <Column
          header="Category"
          field="category"
          sortable
          body={(l: PeriodPriceLine) =>
            l.category ? <Tag value={l.category} severity="success" /> : <span className="text-color-secondary">Uncategorized</span>
          }
        />
        <Column
          header="Average price"
          field="average"
          sortable
          body={(l: PeriodPriceLine) => (
            <span>
              <strong>{formatLkr(l.average)}</strong> <span className="text-color-secondary">/ {l.unit}</span>
            </span>
          )}
        />
        <Column
          header="Range"
          body={(l: PeriodPriceLine) =>
            l.min === l.max ? (
              <span className="text-color-secondary">—</span>
            ) : (
              <span className="white-space-nowrap">
                {formatLkr(l.min)} – {formatLkr(l.max)}
              </span>
            )
          }
        />
        <Column header="Days priced" field="days" sortable />
        <Column
          header={`vs previous ${noun}`}
          body={(l: PeriodPriceLine) => <PriceChange current={l.average} previous={l.previous} />}
        />
      </DataTable>
    </div>
  );
}

/** "↑ 3 up  ↓ 2 down", or "No change". */
function ChangeCounts({ up, down }: { up: number; down: number }) {
  if (!up && !down) return <span className="text-color-secondary">No change</span>;
  return (
    <span className="flex align-items-center gap-3">
      {up > 0 && (
        <span className="app-price-up flex align-items-center gap-1">
          <i className="pi pi-arrow-up" style={{ fontSize: "0.75rem" }} aria-hidden />
          {up} up
        </span>
      )}
      {down > 0 && (
        <span className="app-price-down flex align-items-center gap-1">
          <i className="pi pi-arrow-down" style={{ fontSize: "0.75rem" }} aria-hidden />
          {down} down
        </span>
      )}
    </span>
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
