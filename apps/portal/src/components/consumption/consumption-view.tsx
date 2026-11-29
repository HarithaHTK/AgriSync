"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import {
  CONSUMPTION_PERIODS,
  type ConsumptionPeriod,
  type ConsumptionRow,
  formatLkr,
  type Product,
  PERIOD_LABELS,
} from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { AddConsumptionDialog } from "./add-consumption-dialog";
import { EditConsumptionDialog } from "./edit-consumption-dialog";

const HINTS: Record<ConsumptionPeriod, string> = {
  DAILY: "What you used on individual days.",
  WEEKLY:
    "Weeks run Monday to Sunday. When all 7 days of a week have daily records, the week is calculated automatically.",
  MONTHLY:
    "A month is calculated automatically once every day in it is covered by daily records or weeks entered inside the month. Monthly figures are never split into weeks or days.",
};

const date = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...opts });

/** "29 Nov 2026" · "23–29 Nov 2026" · "Nov 2026". */
export function formatPeriod(row: Pick<ConsumptionRow, "period" | "periodStart" | "periodEnd">): string {
  if (row.period === "MONTHLY") return date(row.periodStart, { month: "short", year: "numeric" });
  const end = date(row.periodEnd, { day: "numeric", month: "short", year: "numeric" });
  if (row.period === "DAILY") return end;
  const sameMonth = row.periodStart.slice(0, 7) === row.periodEnd.slice(0, 7);
  const sameYear = row.periodStart.slice(0, 4) === row.periodEnd.slice(0, 4);
  const start = date(row.periodStart, sameMonth ? { day: "numeric" } : { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  return `${start}–${end}`;
}

const formatQty = (n: number) => n.toLocaleString("en-LK", { maximumFractionDigits: 3 });

/** One summary row: all products of one period from one source (entered and calculated are never mixed). */
export interface PeriodGroup {
  key: string;
  period: ConsumptionPeriod;
  periodStart: string;
  periodEnd: string;
  source: ConsumptionRow["source"];
  items: ConsumptionRow[];
  productCount: number;
  /** Distinct named categories in this period (sorted). */
  categories: string[];
  /** Whether any product in this period has no category. */
  hasUncategorized: boolean;
  totalSpent: number;
}

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Groups rows by period + source; newest period first, entered before calculated. */
export function groupByPeriod(rows: ConsumptionRow[]): PeriodGroup[] {
  const groups = new Map<string, PeriodGroup>();
  for (const r of rows) {
    const key = `${r.periodStart}:${r.source}`;
    const g = groups.get(key) ?? {
      key,
      period: r.period,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      source: r.source,
      items: [],
      productCount: 0,
      categories: [],
      hasUncategorized: false,
      totalSpent: 0,
    };
    g.items.push(r);
    g.totalSpent = round(g.totalSpent + r.amountSpent, 2);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({
      ...g,
      productCount: new Set(g.items.map((i) => i.product.toLowerCase())).size,
      categories: [...new Set(g.items.flatMap((i) => (i.category ? [i.category] : [])))].sort(),
      hasUncategorized: g.items.some((i) => !i.category),
      items: [...g.items].sort((a, b) => a.product.localeCompare(b.product)),
    }))
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart) || a.source.localeCompare(b.source));
}

const categoriesTooltip = (g: PeriodGroup) =>
  [...g.categories, ...(g.hasUncategorized ? ["Uncategorized"] : [])].join(", ");

const CategoryCell = ({ category }: { category: string | null }) =>
  category ? <Tag value={category} severity="success" /> : <span className="text-color-secondary">Uncategorized</span>;

const SourceTag = ({ source }: { source: ConsumptionRow["source"] }) =>
  source === "ENTERED" ? (
    <Tag value="Entered" severity="success" />
  ) : (
    <Tag value="Calculated" severity="info" icon="pi pi-calculator" />
  );

/** Consumption tabs (Daily / Weekly / Monthly) with entered and calculated rows; refreshes the page after changes. */
export function ConsumptionView({
  rows,
  products,
}: {
  rows: Record<ConsumptionPeriod, ConsumptionRow[]>;
  products: Product[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState(0);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<ConsumptionRow | null>(null);
  const [editing, setEditing] = useState<ConsumptionRow | null>(null);
  const groups = useMemo(
    () => Object.fromEntries(CONSUMPTION_PERIODS.map((p) => [p, groupByPeriod(rows[p])])) as Record<ConsumptionPeriod, PeriodGroup[]>,
    [rows],
  );

  function done(message: string) {
    setAdding(false);
    setDeleting(null);
    setEditing(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Consumption records"
        actions={<Button type="button" label="Add consumption" icon="pi pi-plus" onClick={() => setAdding(true)} />}
        flush
      >
        <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)} className="app-tabs">
          {CONSUMPTION_PERIODS.map((period) => (
            <TabPanel
              key={period}
              header={
                <span className="flex align-items-center gap-2">
                  {PERIOD_LABELS[period]}
                  <Tag value={String(groups[period].length)} severity="secondary" rounded />
                </span>
              }
            >
              <PeriodGroupsTable
                hint={HINTS[period]}
                groups={groups[period]}
                onEdit={setEditing}
                onDelete={setDeleting}
              />
            </TabPanel>
          ))}
        </TabView>
      </SectionCard>

      {adding && (
        <AddConsumptionDialog
          defaultPeriod={CONSUMPTION_PERIODS[tab]}
          products={products}
          onClose={() => setAdding(false)}
          onSaved={(count, period) => {
            setTab(CONSUMPTION_PERIODS.indexOf(period));
            done(`Added ${count} ${count === 1 ? "record" : "records"}.`);
          }}
        />
      )}
      {editing && (
        <EditConsumptionDialog
          row={editing}
          periodLabel={formatPeriod(editing)}
          products={products}
          onClose={() => setEditing(null)}
          onSaved={(r) => done(`Saved changes to ${r.product} (${formatPeriod(r)}).`)}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          header="Delete this record?"
          confirmLabel="Yes, delete record"
          endpoint={`/api/consumption/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => done(`Deleted ${deleting.product} (${formatPeriod(deleting)}).`)}
          summary={[
            { label: "Product", value: deleting.product },
            { label: "Category", value: deleting.category ?? "Uncategorized" },
            { label: "Period", value: `${PERIOD_LABELS[deleting.period]} · ${formatPeriod(deleting)}` },
            { label: "Quantity", value: `${formatQty(deleting.quantity)} ${deleting.unit}` },
            { label: "Spent", value: formatLkr(deleting.amountSpent) },
          ]}
          note="This can't be undone. Calculated weekly and monthly totals that include this record will be recalculated."
        >
          You&apos;re about to permanently delete this consumption record:
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

/** One expandable row per period with totals; expanding it lists that period's products. */
function PeriodGroupsTable({
  hint,
  groups,
  onEdit,
  onDelete,
}: {
  hint: string;
  groups: PeriodGroup[];
  onEdit: (row: ConsumptionRow) => void;
  onDelete: (row: ConsumptionRow) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const allExpanded = groups.length > 0 && groups.every((g) => expanded[g.key]);
  const total = groups.reduce((sum, g) => sum + g.totalSpent, 0);

  const toggle = (g: PeriodGroup) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[g.key]) delete next[g.key];
      else next[g.key] = true;
      return next;
    });

  return (
    <>
      <div className="flex flex-wrap align-items-center justify-content-between gap-2 px-4 py-3">
        <p className="text-color-secondary m-0 line-height-3 flex-1" style={{ minWidth: "16rem" }}>
          {hint}
        </p>
        {groups.length > 0 && (
          <Button
            type="button"
            text
            size="small"
            icon={allExpanded ? "pi pi-angle-double-up" : "pi pi-angle-double-down"}
            label={allExpanded ? "Collapse all" : "Expand all"}
            onClick={() => setExpanded(allExpanded ? {} : Object.fromEntries(groups.map((g) => [g.key, true])))}
          />
        )}
      </div>
      <DataTable
        value={groups}
        dataKey="key"
        size="small"
        className="app-table app-period-table"
        emptyMessage="No records yet. Use “Add consumption” to record what you used."
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        onRowClick={(e) => toggle(e.data as PeriodGroup)}
        rowExpansionTemplate={(g: PeriodGroup) => <PeriodDetail group={g} onEdit={onEdit} onDelete={onDelete} />}
        footer={
          groups.length > 0 && (
            <div className="flex justify-content-end gap-2 px-4">
              <span className="text-color-secondary">Total spent (entered + calculated):</span>
              <strong>{formatLkr(total)}</strong>
            </div>
          )
        }
      >
        <Column expander style={{ width: "3.5rem" }} />
        <Column header="Period" field="periodStart" sortable body={(g: PeriodGroup) => formatPeriod(g)} className="font-medium" />
        <Column
          header="Products"
          field="productCount"
          sortable
          body={(g: PeriodGroup) => <Tag value={String(g.productCount)} severity="secondary" rounded />}
        />
        <Column
          header="Categories"
          field="categories.length"
          sortable
          body={(g: PeriodGroup) => (
            <Tag
              value={String(g.categories.length)}
              severity="secondary"
              rounded
              title={categoriesTooltip(g)}
              aria-label={`${g.categories.length} categories: ${categoriesTooltip(g)}`}
            />
          )}
        />
        <Column header="Total spent" field="totalSpent" sortable body={(g: PeriodGroup) => formatLkr(g.totalSpent)} />
        <Column header="Source" field="source" sortable body={(g: PeriodGroup) => <SourceTag source={g.source} />} />
      </DataTable>
    </>
  );
}

/** The products recorded (or calculated) for one period. */
function PeriodDetail({
  group,
  onEdit,
  onDelete,
}: {
  group: PeriodGroup;
  onEdit: (row: ConsumptionRow) => void;
  onDelete: (row: ConsumptionRow) => void;
}) {
  return (
    <div className="app-period-detail">
      <DataTable
        value={group.items}
        dataKey={(r: ConsumptionRow) => r.id ?? `calc-${r.periodStart}-${r.product}-${r.unit}`}
        size="small"
        className="app-table"
      >
        <Column header="Product" field="product" sortable className="font-medium" />
        <Column header="Category" field="category" sortable body={(r: ConsumptionRow) => <CategoryCell category={r.category} />} />
        <Column
          header="Quantity"
          field="quantity"
          sortable
          body={(r: ConsumptionRow) => `${formatQty(r.quantity)} ${r.unit}`}
        />
        <Column header="Spent" field="amountSpent" sortable body={(r: ConsumptionRow) => formatLkr(r.amountSpent)} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(r: ConsumptionRow) =>
            r.id ? (
              <div className="flex justify-content-end gap-1">
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  rounded
                  text
                  aria-label={`Edit ${r.product} for ${formatPeriod(r)}`}
                  tooltip="Edit"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => onEdit(r)}
                />
                <Button
                  type="button"
                  icon="pi pi-trash"
                  rounded
                  text
                  severity="danger"
                  aria-label={`Delete ${r.product} for ${formatPeriod(r)}`}
                  tooltip="Delete"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => onDelete(r)}
                />
              </div>
            ) : (
              <span className="text-color-secondary text-sm">Calculated</span>
            )
          }
        />
      </DataTable>
    </div>
  );
}
