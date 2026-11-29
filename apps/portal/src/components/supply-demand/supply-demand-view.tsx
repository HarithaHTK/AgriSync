"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { ProgressBar } from "primereact/progressbar";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { usePagination } from "@/lib/pagination";
import {
  CONSUMPTION_PERIODS,
  type ConsumptionPeriod,
  type Demand,
  type DemandStatus,
  formatLkr,
  PERIOD_LABELS,
  type Product,
  type Supply,
} from "@/lib/types";
import { formatPeriod } from "../consumption/period-dates";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { DemandDialog } from "./demand-dialog";
import { formatDue, formatQty, remainingOf, STATUS_LABELS, STATUS_SEVERITY, statusOf } from "./demand-utils";
import { SupplyDialog } from "./supply-dialog";

const ALL = "__all";
const TABS = ["DEMAND", "SUPPLY"] as const;
type Tab = (typeof TABS)[number];
const TAB_HINTS: Record<Tab, string> = {
  DEMAND:
    "Add how much of a product you need each day, week or month. Weekly and monthly demands can be supplied all at once, or split into portions needed by set days.",
  SUPPLY:
    "Every demand with what your suppliers have delivered against it. Several suppliers can share a demand: for portioned demands, record each delivery against its portion. Expand a demand to see who supplied what.",
};

const PERIOD_FILTER = [{ label: "All periods", value: ALL }, ...CONSUMPTION_PERIODS.map((p) => ({ label: PERIOD_LABELS[p], value: p }))];
const STATUS_FILTER = [
  { label: "Any status", value: ALL },
  ...(Object.keys(STATUS_LABELS) as DemandStatus[]).map((s) => ({ label: STATUS_LABELS[s], value: s })),
];

type Modal =
  | { kind: "demand"; demand?: Demand }
  | { kind: "deleteDemand"; demand: Demand }
  | { kind: "supply"; demand: Demand; supply?: Supply }
  | { kind: "deleteSupply"; demand: Demand; supply: Supply }
  | null;

const qtyWithUnit = (n: number, unit: string) => `${formatQty(n)} ${unit}`;

/** Demand and Supply tabs over the same demands. Rows come from the server page; after a change we router.refresh(). */
export function SupplyDemandView({ demands, supplies, products }: { demands: Demand[]; supplies: Supply[]; products: Product[] }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [tab, setTab] = useState<Tab>("DEMAND");
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);

  function done(message: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  const suppliesByDemand = useMemo(() => {
    const map = new Map<string, Supply[]>();
    for (const s of supplies) map.set(s.demandId, [...(map.get(s.demandId) ?? []), s]);
    return map;
  }, [supplies]);

  const supplierNames = useMemo(
    () => [...new Set(supplies.map((s) => s.supplierName))].sort((a, b) => a.localeCompare(b)),
    [supplies],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return demands.filter(
      (d) =>
        (periodFilter === ALL || d.period === periodFilter) &&
        (statusFilter === ALL || d.status === statusFilter) &&
        (!q ||
          d.product.toLowerCase().includes(q) ||
          (d.category ?? "").toLowerCase().includes(q) ||
          (suppliesByDemand.get(d.id) ?? []).some((s) => s.supplierName.toLowerCase().includes(q))),
    );
  }, [demands, search, periodFilter, statusFilter, suppliesByDemand]);
  const filterKey = [search.trim(), periodFilter, statusFilter].join("|");
  const emptyMessage = demands.length ? "No demands match your filters." : "No demands yet. Use “Add demand” to add one.";

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Supply & demand"
        actions={<Button type="button" label="Add demand" icon="pi pi-plus" onClick={() => setModal({ kind: "demand" })} />}
        flush
      >
        <TabView activeIndex={TABS.indexOf(tab)} onTabChange={(e) => setTab(TABS[e.index])} className="app-tabs" renderActiveOnly>
          <TabPanel header={<TabHeader label="Demand" count={demands.length} />} />
          <TabPanel header={<TabHeader label="Supply" count={supplies.length} />} />
        </TabView>
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{TAB_HINTS[tab]}</p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === "SUPPLY" ? "Search products or suppliers" : "Search products or categories"}
              aria-label="Search"
              className="w-full"
            />
          </IconField>
          <Dropdown
            value={periodFilter}
            options={PERIOD_FILTER}
            onChange={(e) => setPeriodFilter(e.value as string)}
            aria-label="Filter by period"
            style={{ minWidth: "10rem" }}
          />
          <Dropdown
            value={statusFilter}
            options={STATUS_FILTER}
            onChange={(e) => setStatusFilter(e.value as string)}
            aria-label="Filter by status"
            style={{ minWidth: "11rem" }}
          />
        </div>
        {tab === "DEMAND" ? (
          <DemandTable
            demands={visible}
            filterKey={filterKey}
            emptyMessage={emptyMessage}
            onEdit={(d) => setModal({ kind: "demand", demand: d })}
            onDelete={(d) => setModal({ kind: "deleteDemand", demand: d })}
          />
        ) : (
          <SupplyTable
            demands={visible}
            suppliesByDemand={suppliesByDemand}
            filterKey={filterKey}
            emptyMessage={emptyMessage}
            onAdd={(d) => setModal({ kind: "supply", demand: d })}
            onEdit={(d, s) => setModal({ kind: "supply", demand: d, supply: s })}
            onDelete={(d, s) => setModal({ kind: "deleteSupply", demand: d, supply: s })}
          />
        )}
      </SectionCard>

      {modal?.kind === "demand" && (
        <DemandDialog
          demand={modal.demand}
          products={products}
          onClose={() => setModal(null)}
          onSaved={(d) =>
            done(`${modal.demand ? "Saved" : "Added"} the ${PERIOD_LABELS[d.period].toLowerCase()} demand for ${d.product} (${formatPeriod(d)}).`)
          }
        />
      )}
      {modal?.kind === "deleteDemand" && (
        <ConfirmDeleteDialog
          header="Delete this demand?"
          confirmLabel="Yes, delete demand"
          summary={[
            { label: "Product", value: modal.demand.product },
            { label: PERIOD_LABELS[modal.demand.period], value: formatPeriod(modal.demand) },
            { label: "Quantity", value: qtyWithUnit(modal.demand.quantity, modal.demand.unit) },
            { label: "Supplies", value: String(suppliesByDemand.get(modal.demand.id)?.length ?? 0) },
          ]}
          note="This can't be undone. Its portions and every supply recorded against it are deleted too."
          endpoint={`/api/demands/${modal.demand.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the demand for ${modal.demand.product} (${formatPeriod(modal.demand)}).`)}
        >
          You&apos;re about to permanently remove this demand:
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "supply" && (
        <SupplyDialog
          demand={modal.demand}
          supply={modal.supply}
          supplierNames={supplierNames}
          onClose={() => setModal(null)}
          onSaved={(s) =>
            done(`${modal.supply ? "Saved" : "Added"} ${qtyWithUnit(s.quantity, s.unit)} of ${s.product} from ${s.supplierName}.`)
          }
        />
      )}
      {modal?.kind === "deleteSupply" && (
        <ConfirmDeleteDialog
          header="Delete this supply?"
          confirmLabel="Yes, delete supply"
          summary={[
            { label: "Product", value: modal.supply.product },
            { label: "Supplier", value: modal.supply.supplierName },
            { label: "Supplied on", value: formatDue(modal.supply.date, true) },
            { label: "Quantity", value: qtyWithUnit(modal.supply.quantity, modal.supply.unit) },
          ]}
          endpoint={`/api/supplies/${modal.supply.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted the supply from ${modal.supply.supplierName}.`)}
        >
          You&apos;re about to permanently remove this supply. The demand stays.
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

function TabHeader({ label, count }: { label: string; count: number }) {
  return (
    <span className="flex align-items-center gap-2">
      {label}
      <Tag value={String(count)} severity="secondary" rounded />
    </span>
  );
}

function PeriodCell({ d }: { d: { period: ConsumptionPeriod; periodStart: string; periodEnd: string } }) {
  return (
    <span className="flex flex-column gap-1">
      <span className="font-medium white-space-nowrap">{formatPeriod(d)}</span>
      <small className="text-color-secondary">{PERIOD_LABELS[d.period]}</small>
    </span>
  );
}

function ProductCell({ d }: { d: Demand }) {
  return (
    <span className="flex flex-column gap-1">
      <span className="font-medium">{d.product}</span>
      <small className="text-color-secondary">{d.category ?? "Uncategorized"}</small>
    </span>
  );
}

function StatusTag({ status }: { status: DemandStatus }) {
  return <Tag value={STATUS_LABELS[status]} severity={STATUS_SEVERITY[status]} />;
}

/** "30 of 100 kg" with a thin progress bar. */
function Progress({ supplied, quantity, unit }: { supplied: number; quantity: number; unit: string }) {
  const pct = quantity > 0 ? Math.min(100, Math.round((supplied / quantity) * 100)) : 0;
  return (
    <span className="flex flex-column gap-1" style={{ minWidth: "8rem" }}>
      <span className="white-space-nowrap">
        {formatQty(supplied)} <span className="text-color-secondary">of {qtyWithUnit(quantity, unit)}</span>
      </span>
      <ProgressBar value={pct} showValue={false} style={{ height: "0.35rem" }} aria-label={`${pct}% supplied`} />
    </span>
  );
}

function RowButtons({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <div className="flex justify-content-end gap-2">
      <Button
        type="button"
        icon="pi pi-pencil"
        rounded
        text
        aria-label={`Edit ${label}`}
        tooltip="Edit"
        tooltipOptions={{ position: "top" }}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
      />
      <Button
        type="button"
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        aria-label={`Delete ${label}`}
        tooltip="Delete"
        tooltipOptions={{ position: "top" }}
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
      />
    </div>
  );
}

function DemandTable({
  demands,
  filterKey,
  emptyMessage,
  onEdit,
  onDelete,
}: {
  demands: Demand[];
  filterKey: string;
  emptyMessage: string;
  onEdit: (d: Demand) => void;
  onDelete: (d: Demand) => void;
}) {
  const paging = usePagination(demands.length, filterKey);
  return (
    <DataTable value={demands} dataKey="id" size="small" className="app-table" emptyMessage={emptyMessage} {...paging}>
      <Column header="Period" body={(d: Demand) => <PeriodCell d={d} />} />
      <Column header="Product" body={(d: Demand) => <ProductCell d={d} />} />
      <Column header="Quantity" body={(d: Demand) => <strong className="white-space-nowrap">{qtyWithUnit(d.quantity, d.unit)}</strong>} />
      <Column
        header="Supplied"
        body={(d: Demand) =>
          d.fulfillment === "AT_ONCE" ? (
            <span>All at once</span>
          ) : (
            <span className="flex flex-column gap-1">
              <span>
                {d.portions.length} portion{d.portions.length === 1 ? "" : "s"}
              </span>
              <small className="text-color-secondary">
                {d.portions.map((p) => `${formatDue(p.dueDate)}: ${formatQty(p.quantity)}`).join(" · ")}
              </small>
            </span>
          )
        }
      />
      <Column header="Status" body={(d: Demand) => <StatusTag status={d.status} />} />
      <Column
        header={<span className="p-hidden-accessible">Actions</span>}
        align="right"
        body={(d: Demand) => <RowButtons label={`demand for ${d.product}`} onEdit={() => onEdit(d)} onDelete={() => onDelete(d)} />}
      />
    </DataTable>
  );
}

/** One expandable row per demand; expanding shows its portions and the supplies recorded against it. */
function SupplyTable({
  demands,
  suppliesByDemand,
  filterKey,
  emptyMessage,
  onAdd,
  onEdit,
  onDelete,
}: {
  demands: Demand[];
  suppliesByDemand: Map<string, Supply[]>;
  filterKey: string;
  emptyMessage: string;
  onAdd: (d: Demand) => void;
  onEdit: (d: Demand, s: Supply) => void;
  onDelete: (d: Demand, s: Supply) => void;
}) {
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const paging = usePagination(demands.length, filterKey);
  const allExpanded = demands.length > 0 && demands.every((d) => expanded[d.id]);

  const toggle = (d: Demand) =>
    setExpanded((e) => {
      const next = { ...e };
      if (next[d.id]) delete next[d.id];
      else next[d.id] = true;
      return next;
    });

  return (
    <>
      {demands.length > 0 && (
        <div className="flex justify-content-end px-4 pb-2">
          <Button
            type="button"
            text
            size="small"
            icon={allExpanded ? "pi pi-angle-double-up" : "pi pi-angle-double-down"}
            label={allExpanded ? "Collapse all" : "Expand all"}
            onClick={() => setExpanded(allExpanded ? {} : Object.fromEntries(demands.map((d) => [d.id, true])))}
          />
        </div>
      )}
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
        rowExpansionTemplate={(d: Demand) => (
          <SupplyDetail demand={d} supplies={suppliesByDemand.get(d.id) ?? []} onEdit={onEdit} onDelete={onDelete} />
        )}
      >
        <Column expander style={{ width: "3.5rem" }} />
        <Column header="Period" body={(d: Demand) => <PeriodCell d={d} />} />
        <Column header="Product" body={(d: Demand) => <ProductCell d={d} />} />
        <Column header="Supplied vs demand" body={(d: Demand) => <Progress supplied={d.supplied} quantity={d.quantity} unit={d.unit} />} />
        <Column
          header="Still needed"
          body={(d: Demand) => {
            const left = remainingOf(d.quantity, d.supplied);
            return left > 0 ? <span className="white-space-nowrap">{qtyWithUnit(left, d.unit)}</span> : <span className="text-color-secondary">—</span>;
          }}
        />
        <Column header="Status" body={(d: Demand) => <StatusTag status={d.status} />} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(d: Demand) => (
            <Button
              type="button"
              label="Add supply"
              icon="pi pi-plus"
              size="small"
              outlined
              onClick={(e) => {
                e.stopPropagation();
                onAdd(d);
              }}
            />
          )}
        />
      </DataTable>
    </>
  );
}

function SupplyDetail({
  demand,
  supplies,
  onEdit,
  onDelete,
}: {
  demand: Demand;
  supplies: Supply[];
  onEdit: (d: Demand, s: Supply) => void;
  onDelete: (d: Demand, s: Supply) => void;
}) {
  /** Each portion's suppliers and how much each brought, e.g. "Lanka Agro 30 kg · Ceylon Farm 20 kg". */
  const suppliersOf = (portionId: string) => {
    const totals = new Map<string, number>();
    for (const s of supplies) if (s.portionId === portionId) totals.set(s.supplierName, (totals.get(s.supplierName) ?? 0) + s.quantity);
    return [...totals].map(([name, q]) => ({ name, q }));
  };

  return (
    <div className="app-period-detail flex flex-column gap-3">
      {demand.fulfillment === "PORTIONS" && (
        <DataTable value={demand.portions} dataKey="id" size="small" className="app-table" header="Portions">
          <Column header="Needed by" body={(p: Demand["portions"][number]) => formatDue(p.dueDate, true)} className="font-medium" />
          <Column header="Expected" body={(p: Demand["portions"][number]) => qtyWithUnit(p.quantity, demand.unit)} />
          <Column header="Supplied" body={(p: Demand["portions"][number]) => qtyWithUnit(p.supplied, demand.unit)} />
          <Column
            header="Suppliers"
            body={(p: Demand["portions"][number]) => {
              const list = suppliersOf(p.id);
              return list.length ? (
                <span className="flex flex-column gap-1">
                  {list.map((x) => (
                    <span key={x.name}>
                      {x.name} <span className="text-color-secondary">{qtyWithUnit(Math.round(x.q * 1000) / 1000, demand.unit)}</span>
                    </span>
                  ))}
                </span>
              ) : (
                <span className="text-color-secondary">—</span>
              );
            }}
          />
          <Column
            header="Still needed"
            body={(p: Demand["portions"][number]) => {
              const left = remainingOf(p.quantity, p.supplied);
              return left > 0 ? qtyWithUnit(left, demand.unit) : <span className="text-color-secondary">—</span>;
            }}
          />
          <Column header="Status" body={(p: Demand["portions"][number]) => <StatusTag status={statusOf(p.quantity, p.supplied)} />} />
        </DataTable>
      )}
      <DataTable
        value={supplies}
        dataKey="id"
        size="small"
        className="app-table"
        header="Supplies"
        emptyMessage="Nothing supplied yet. Use “Add supply” to record a delivery."
      >
        <Column header="Supplied on" body={(s: Supply) => formatDue(s.date, true)} className="font-medium" />
        <Column header="Supplier" field="supplierName" />
        <Column header="Quantity" body={(s: Supply) => <strong>{qtyWithUnit(s.quantity, s.unit)}</strong>} />
        <Column
          header="Unit price"
          body={(s: Supply) =>
            s.unitPrice === null ? (
              <span className="text-color-secondary">—</span>
            ) : (
              <span className="flex flex-column gap-1">
                <span>
                  {formatLkr(s.unitPrice)} <span className="text-color-secondary">/ {s.unit}</span>
                </span>
                <small className="text-color-secondary">Total {formatLkr(Math.round(s.unitPrice * s.quantity * 100) / 100)}</small>
              </span>
            )
          }
        />
        {demand.fulfillment === "PORTIONS" && (
          <Column
            header="Portion"
            body={(s: Supply) =>
              s.portionDueDate ? `Due ${formatDue(s.portionDueDate)}` : <Tag value="Choose a portion" severity="warning" />
            }
          />
        )}
        <Column
          header="Notes"
          body={(s: Supply) => (s.notes ? <span className="line-height-3">{s.notes}</span> : <span className="text-color-secondary">—</span>)}
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(s: Supply) => (
            <RowButtons label={`supply from ${s.supplierName}`} onEdit={() => onEdit(demand, s)} onDelete={() => onDelete(demand, s)} />
          )}
        />
      </DataTable>
    </div>
  );
}
