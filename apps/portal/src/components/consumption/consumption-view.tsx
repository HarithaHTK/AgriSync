"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { usePagination } from "@/lib/pagination";
import {
  CONSUMPTION_PERIODS,
  type ConsumptionPeriod,
  type ConsumptionRow,
  formatLkr,
  type ImportResult,
  type Product,
  PERIOD_LABELS,
  type Supply,
} from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { CsvImportDialog } from "../csv-import-dialog";
import { ConsumptionExportDialog } from "./consumption-export";
import { SectionCard } from "../section-card";
import { type AddConsumptionInitial, AddConsumptionDialog } from "./add-consumption-dialog";
import { ConsumptionDetailsDialog } from "./consumption-details-dialog";
import { EditConsumptionDialog } from "./edit-consumption-dialog";
import { formatPeriod } from "./period-dates";
import {
  type Amount,
  calculatedOnlyIndex,
  type GroupStatus,
  type PeriodGroup,
  type ProductLine,
  reconcile,
} from "./reconcile";

const HINTS: Record<ConsumptionPeriod, string> = {
  DAILY: "What you used on individual days.",
  WEEKLY:
    "Weeks run Monday to Sunday. When all 7 days of a week have daily records, the week is calculated automatically. Edit a calculated week to save your own figures; where they differ, the system's amount is shown alongside.",
  MONTHLY:
    "A month is calculated automatically once every day in it is covered by daily records or weeks entered inside the month. Edit a calculated month to save your own figures. Monthly figures are never split into weeks or days.",
};

const formatQty = (n: number) => n.toLocaleString("en-LK", { maximumFractionDigits: 3 });

const formatAmount = (a: Amount) => `${formatQty(a.quantity)} ${a.unit}`;
/** Spent ÷ quantity per unit, e.g. "Rs. 250.00 / kg". */
const formatUnitPrice = (a: Amount) =>
  a.quantity > 0 ? `${formatLkr(Math.round((a.amountSpent / a.quantity) * 100) / 100)} / ${a.unit}` : "—";

const categoriesTooltip = (g: PeriodGroup) =>
  [...g.categories, ...(g.hasUncategorized ? ["Uncategorized"] : [])].join(", ");

const CategoryCell = ({ category }: { category: string | null }) =>
  category ? <Tag value={category} severity="success" /> : <span className="text-color-secondary">Uncategorized</span>;

const STATUS_TAG: Record<GroupStatus, { value: string; severity: "success" | "info" | "warning"; icon?: string; title: string }> = {
  entered: { value: "Entered", severity: "success", title: "Entered by you." },
  calculated: { value: "Calculated", severity: "info", icon: "pi pi-calculator", title: "Calculated by the system from your daily or weekly records." },
  confirmed: { value: "Confirmed", severity: "success", icon: "pi pi-check", title: "Your figures match the system-calculated ones." },
  adjusted: { value: "Adjusted", severity: "warning", icon: "pi pi-pencil", title: "Your figures differ from the system-calculated ones." },
  mixed: { value: "Mixed", severity: "info", icon: "pi pi-clone", title: "Some figures are yours, others are still system-calculated." },
};

const StatusTag = ({ status }: { status: GroupStatus }) => {
  const t = STATUS_TAG[status];
  return <Tag value={t.value} severity={t.severity} icon={t.icon} title={t.title} />;
};

/** Effective value, with the system's figure underneath when the user's differs. */
function Compared({ main, system }: { main: string; system?: string | null }) {
  return (
    <span className="flex flex-column">
      <span>{main}</span>
      {system && <small className="text-color-secondary white-space-nowrap">System: {system}</small>}
    </span>
  );
}

const unitLabel = (p: ConsumptionPeriod) => (p === "MONTHLY" ? "month" : "week");

const CONSUMPTION_TEMPLATE = [
  ["period", "date", "product", "quantity", "unit", "unit_price", "amount_spent"],
  ["daily", "2026-11-25", "Urea fertilizer", "2", "kg", "150", ""],
  ["weekly", "2026-11-16", "Diesel", "12", "L", "", "4200"],
  ["monthly", "2026-10-01", "Tomato seeds", "4", "packs", "350", "1400"],
];

function importSummary(r: ImportResult) {
  const parts = [`Imported ${r.imported} record${r.imported === 1 ? "" : "s"}`];
  if (r.createdProducts?.length) parts.push(`created ${r.createdProducts.length} new product${r.createdProducts.length === 1 ? "" : "s"}`);
  if (r.skipped) parts.push(`skipped ${r.skipped} rejected row${r.skipped === 1 ? "" : "s"}`);
  return parts.join(", ") + ".";
}

/** Consumption tabs (Daily / Weekly / Monthly). Entered and calculated figures are reconciled per period. */
export function ConsumptionView({
  rows,
  products,
  supplies,
}: {
  rows: Record<ConsumptionPeriod, ConsumptionRow[]>;
  products: Product[];
  /** For each record's supply breakdown. */
  supplies: Supply[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState(0);
  /** Add dialog: `{}` opens it blank, `initial` pre-fills/locks it. */
  const [adding, setAdding] = useState<{ initial?: AddConsumptionInitial } | null>(null);
  const [deleting, setDeleting] = useState<ConsumptionRow | null>(null);
  const [editing, setEditing] = useState<ConsumptionRow | null>(null);
  const [viewing, setViewing] = useState<{ group: PeriodGroup; line: ProductLine } | null>(null);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const groups = useMemo(
    () => Object.fromEntries(CONSUMPTION_PERIODS.map((p) => [p, reconcile(rows[p])])) as Record<ConsumptionPeriod, PeriodGroup[]>,
    [rows],
  );
  const calculatedByPeriod = useMemo(
    () => ({ ...calculatedOnlyIndex(groups.WEEKLY), ...calculatedOnlyIndex(groups.MONTHLY) }),
    [groups],
  );

  function done(message: string) {
    setAdding(null);
    setDeleting(null);
    setEditing(null);
    setImporting(false);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  /** Edit a calculated line (one product) or review a whole calculated period: saves entered records for it. */
  function editCalculated(g: PeriodGroup, calcRows: ConsumptionRow[]) {
    const single = calcRows.length === 1;
    setAdding({
      initial: {
        period: g.period,
        date: g.periodStart,
        rows: calcRows,
        lockPeriod: true,
        header: single
          ? `Edit ${calcRows[0].product} · ${formatPeriod(g)}`
          : `Review & edit ${unitLabel(g.period)} · ${formatPeriod(g)}`,
      },
    });
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Consumption records"
        actions={
          <>
            <Button type="button" label="Download" icon="pi pi-download" outlined onClick={() => setExporting(true)} />
            <Button type="button" label="Import CSV" icon="pi pi-upload" outlined onClick={() => setImporting(true)} />
            <Button type="button" label="Add consumption" icon="pi pi-plus" onClick={() => setAdding({})} />
          </>
        }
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
                onEditCalculated={editCalculated}
                onView={(group, line) => setViewing({ group, line })}
              />
            </TabPanel>
          ))}
        </TabView>
      </SectionCard>

      {adding && (
        <AddConsumptionDialog
          defaultPeriod={CONSUMPTION_PERIODS[tab]}
          products={products}
          calculatedByPeriod={calculatedByPeriod}
          initial={adding.initial}
          onClose={() => setAdding(null)}
          onSaved={(count, period) => {
            setTab(CONSUMPTION_PERIODS.indexOf(period));
            done(`Saved ${count} ${count === 1 ? "record" : "records"}.`);
          }}
        />
      )}
      {exporting && (
        <ConsumptionExportDialog groups={groups} defaultPeriod={CONSUMPTION_PERIODS[tab]} onClose={() => setExporting(false)} />
      )}
      {importing && (
        <CsvImportDialog
          title="Import consumption from CSV"
          templateName="consumption-template.csv"
          templateRows={CONSUMPTION_TEMPLATE}
          previewEndpoint="/api/consumption/import/preview"
          importEndpoint="/api/consumption/import"
          noun="records"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>period</strong> (required): daily, weekly or monthly.
              </li>
              <li>
                <strong>date</strong> (required, YYYY-MM-DD): any day in the period. Weeks are stored from Monday,
                months from the 1st. Future periods are rejected.
              </li>
              <li>
                <strong>product</strong> (required). Products you don&apos;t have yet are created for you (uncategorized).
              </li>
              <li>
                <strong>quantity</strong> (required, more than 0) and <strong>unit</strong> (optional for existing
                products: their default unit is used; required for new ones).
              </li>
              <li>
                <strong>unit_price</strong> or <strong>amount_spent</strong> in Rs. Spent = quantity × unit price. If
                you fill in both, they must agree.
              </li>
              <li>Up to 1,000 rows and 1 MB per file.</li>
            </ul>
          }
          onClose={() => setImporting(false)}
          onImported={(r) => done(importSummary(r))}
        />
      )}
      {viewing && (
        <ConsumptionDetailsDialog
          group={viewing.group}
          line={viewing.line}
          supplies={supplies}
          sourceTag={viewing.group.period !== "DAILY" ? <StatusTag status={viewing.line.status} /> : undefined}
          onClose={() => setViewing(null)}
          onEdit={(r) => {
            setViewing(null);
            setEditing(r);
          }}
          onDelete={(r) => {
            setViewing(null);
            setDeleting(r);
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
          note={
            deleting.period === "DAILY"
              ? "This can't be undone. Calculated weekly and monthly totals that include this record will be recalculated."
              : "This can't be undone. If the system has a calculated figure for this period, it will show again."
          }
        >
          You&apos;re about to permanently delete this consumption record:
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

/** One expandable row per period with reconciled totals; expanding it lists that period's products. */
function PeriodGroupsTable({
  hint,
  groups,
  onEdit,
  onDelete,
  onEditCalculated,
  onView,
}: {
  hint: string;
  groups: PeriodGroup[];
  onEdit: (row: ConsumptionRow) => void;
  onDelete: (row: ConsumptionRow) => void;
  onEditCalculated: (g: PeriodGroup, rows: ConsumptionRow[]) => void;
  onView: (g: PeriodGroup, line: ProductLine) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const allExpanded = groups.length > 0 && groups.every((g) => expanded[g.key]);
  const paging = usePagination(groups.length);
  const total = groups.reduce((sum, g) => sum + g.totalSpent, 0);
  const hasCalculated = groups.some((g) => g.calculatedOnly.length > 0);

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
        {...paging}
        emptyMessage="No records yet. Use “Add consumption” to record what you used."
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        onRowClick={(e) => toggle(e.data as PeriodGroup)}
        rowExpansionTemplate={(g: PeriodGroup) => (
          <PeriodDetail group={g} onEdit={onEdit} onDelete={onDelete} onEditCalculated={onEditCalculated} onView={onView} />
        )}
        footer={
          groups.length > 0 && (
            <div className="flex justify-content-end gap-2 px-4">
              <span className="text-color-secondary">Total spent:</span>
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
        <Column
          header="Total spent"
          field="totalSpent"
          sortable
          body={(g: PeriodGroup) => (
            <Compared
              main={formatLkr(g.totalSpent)}
              system={g.status === "adjusted" && g.systemTotal !== null ? formatLkr(g.systemTotal) : null}
            />
          )}
        />
        <Column header="Source" field="status" sortable body={(g: PeriodGroup) => <StatusTag status={g.status} />} />
        {hasCalculated && (
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(g: PeriodGroup) =>
              g.calculatedOnly.length > 0 && (
                <Button
                  type="button"
                  size="small"
                  outlined
                  icon="pi pi-pencil"
                  label={`Review & edit ${unitLabel(g.period)}`}
                  onClick={() => onEditCalculated(g, g.calculatedOnly)}
                />
              )
            }
          />
        )}
      </DataTable>
    </>
  );
}

/** The products for one period: the user's figure (or the system's), with the system's shown when they differ. */
function PeriodDetail({
  group,
  onEdit,
  onDelete,
  onEditCalculated,
  onView,
}: {
  group: PeriodGroup;
  onEdit: (row: ConsumptionRow) => void;
  onDelete: (row: ConsumptionRow) => void;
  onEditCalculated: (g: PeriodGroup, rows: ConsumptionRow[]) => void;
  onView: (g: PeriodGroup, line: ProductLine) => void;
}) {
  const systemFor = (l: ProductLine) => (l.status === "adjusted" && l.calculated ? l.calculated : null);

  return (
    <div className="app-period-detail">
      <DataTable value={group.lines} dataKey="key" size="small" className="app-table">
        <Column header="Product" field="product" sortable className="font-medium" />
        <Column header="Category" field="category" sortable body={(l: ProductLine) => <CategoryCell category={l.category} />} />
        <Column
          header="Quantity"
          field="effective.quantity"
          sortable
          body={(l: ProductLine) => {
            const sys = systemFor(l);
            return <Compared main={formatAmount(l.effective)} system={sys && formatAmount(sys)} />;
          }}
        />
        <Column
          header="Unit price"
          sortField="unitPrice"
          sortable
          sortFunction={(e) =>
            [...e.data].sort((x: ProductLine, y: ProductLine) => {
              const price = (l: ProductLine) => (l.effective.quantity > 0 ? l.effective.amountSpent / l.effective.quantity : 0);
              return (price(x) - price(y)) * (e.order ?? 1);
            })
          }
          body={(l: ProductLine) => {
            const sys = systemFor(l);
            return <Compared main={formatUnitPrice(l.effective)} system={sys && formatUnitPrice(sys)} />;
          }}
        />
        <Column
          header="Spent"
          field="effective.amountSpent"
          sortable
          body={(l: ProductLine) => {
            const sys = systemFor(l);
            return <Compared main={formatLkr(l.effective.amountSpent)} system={sys && formatLkr(sys.amountSpent)} />;
          }}
        />
        {group.period !== "DAILY" && (
          <Column header="Source" field="status" sortable body={(l: ProductLine) => <StatusTag status={l.status} />} />
        )}
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(l: ProductLine) => (
            <div className="flex align-items-start justify-content-end gap-1">
              <Button
                type="button"
                icon="pi pi-eye"
                rounded
                text
                severity="secondary"
                aria-label={`View details of ${l.product} for ${formatPeriod(group)}`}
                tooltip="View details"
                tooltipOptions={{ position: "top" }}
                onClick={() => onView(group, l)}
              />
              {l.entered.length === 0 ? (
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  rounded
                  text
                  aria-label={`Edit calculated ${l.product} for ${formatPeriod(group)}`}
                  tooltip="Edit (saves your own figures for this period)"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => onEditCalculated(group, [l.calculated!])}
                />
              ) : (
                // One edit/delete per row. With several records (e.g. a supply plus one entered by hand),
                // they open the details, where each record has its own edit/delete.
                <>
                  <Button
                    type="button"
                    icon="pi pi-pencil"
                    rounded
                    text
                    aria-label={`Edit ${l.product} for ${formatPeriod(group)}`}
                    tooltip={l.entered.length > 1 ? `Edit (${l.entered.length} records, choose one in the details)` : "Edit"}
                    tooltipOptions={{ position: "top" }}
                    onClick={() => (l.entered.length > 1 ? onView(group, l) : onEdit(l.entered[0]))}
                  />
                  <Button
                    type="button"
                    icon="pi pi-trash"
                    rounded
                    text
                    severity="danger"
                    aria-label={`Delete ${l.product} for ${formatPeriod(group)}`}
                    tooltip={l.entered.length > 1 ? `Delete (${l.entered.length} records, choose one in the details)` : "Delete"}
                    tooltipOptions={{ position: "top" }}
                    onClick={() => (l.entered.length > 1 ? onView(group, l) : onDelete(l.entered[0]))}
                  />
                </>
              )}
            </div>
          )}
        />
      </DataTable>
    </div>
  );
}
