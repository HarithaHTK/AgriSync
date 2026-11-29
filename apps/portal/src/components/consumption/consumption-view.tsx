"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  CONSUMPTION_PERIODS,
  type ConsumptionPeriod,
  type ConsumptionRow,
  formatLkr,
  PERIOD_LABELS,
} from "@/lib/types";
import { FormErrors } from "../form-errors";
import { SectionCard } from "../section-card";
import { AddConsumptionDialog } from "./add-consumption-dialog";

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

/** Consumption tabs (Daily / Weekly / Monthly) with entered and calculated rows; refreshes the page after changes. */
export function ConsumptionView({ rows }: { rows: Record<ConsumptionPeriod, ConsumptionRow[]> }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState(0);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<ConsumptionRow | null>(null);

  function done(message: string) {
    setAdding(false);
    setDeleting(null);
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
                  <Tag value={String(rows[period].length)} severity="secondary" rounded />
                </span>
              }
            >
              <p className="text-color-secondary m-0 px-4 py-3 line-height-3">{HINTS[period]}</p>
              <PeriodTable rows={rows[period]} onDelete={setDeleting} />
            </TabPanel>
          ))}
        </TabView>
      </SectionCard>

      {adding && (
        <AddConsumptionDialog
          defaultPeriod={CONSUMPTION_PERIODS[tab]}
          onClose={() => setAdding(false)}
          onSaved={(count, period) => {
            setTab(CONSUMPTION_PERIODS.indexOf(period));
            done(`Added ${count} ${count === 1 ? "record" : "records"}.`);
          }}
        />
      )}
      {deleting && (
        <DeleteRecordDialog
          row={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => done(`Deleted ${deleting.product} (${formatPeriod(deleting)}).`)}
        />
      )}
    </>
  );
}

function PeriodTable({ rows, onDelete }: { rows: ConsumptionRow[]; onDelete: (row: ConsumptionRow) => void }) {
  const total = rows.reduce((sum, r) => sum + r.amountSpent, 0);
  return (
    <DataTable
      value={rows}
      dataKey={(r: ConsumptionRow) => r.id ?? `calc-${r.periodStart}-${r.product}-${r.unit}`}
      size="small"
      emptyMessage="No records yet. Use “Add consumption” to record what you used."
      className="app-table"
      footer={
        rows.length > 0 && (
          <div className="flex justify-content-end gap-2 px-4">
            <span className="text-color-secondary">Total spent (entered + calculated):</span>
            <strong>{formatLkr(total)}</strong>
          </div>
        )
      }
    >
      <Column header="Period" field="periodStart" sortable body={(r: ConsumptionRow) => formatPeriod(r)} />
      <Column header="Product" field="product" sortable />
      <Column
        header="Quantity"
        field="quantity"
        sortable
        body={(r: ConsumptionRow) => `${formatQty(r.quantity)} ${r.unit}`}
      />
      <Column header="Spent" field="amountSpent" sortable body={(r: ConsumptionRow) => formatLkr(r.amountSpent)} />
      <Column
        header="Source"
        field="source"
        sortable
        body={(r: ConsumptionRow) =>
          r.source === "ENTERED" ? (
            <Tag value="Entered" severity="success" />
          ) : (
            <Tag value="Calculated" severity="info" icon="pi pi-calculator" />
          )
        }
      />
      <Column
        header={<span className="p-hidden-accessible">Actions</span>}
        align="right"
        body={(r: ConsumptionRow) =>
          r.id && (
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
          )
        }
      />
    </DataTable>
  );
}

function DeleteRecordDialog({
  row,
  onClose,
  onDeleted,
}: {
  row: ConsumptionRow;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("DELETE", `/api/consumption/${row.id}`);
    setBusy(false);
    if (result.ok) onDeleted();
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "28rem" }}
      breakpoints={{ "640px": "95vw" }}
      header="Delete record?"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            label={busy ? "Deleting…" : "Delete record"}
            icon="pi pi-trash"
            severity="danger"
            onClick={confirmDelete}
            loading={busy}
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          <strong>{row.product}</strong> ({formatQty(row.quantity)} {row.unit}, {formatLkr(row.amountSpent)}) for{" "}
          {formatPeriod(row)} will be deleted. Calculated weekly and monthly totals update automatically.
        </p>
      </div>
    </Dialog>
  );
}
