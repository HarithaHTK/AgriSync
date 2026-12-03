"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import type { WasteRecord } from "@/lib/types";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { QUALITY_LABELS, QUALITY_SEVERITY } from "./stock-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };
const pad = (n: number) => String(n).padStart(2, "0");
/** The day it was wasted, in the viewer's time zone. */
const localDay = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Every waste record (stock moved to waste or discarded from a lot), newest first, with totals and a download. */
export function WastePanel({ records }: { records: WasteRecord[] }) {
  const [query, setQuery] = useState("");
  const [downloading, setDownloading] = useState(false);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return records;
    return records.filter((r) => [r.lotCode, r.product, r.category ?? "", r.reason ?? "", r.supplierName].some((s) => s.toLowerCase().includes(q)));
  }, [records, query]);
  const totals = new Map<string, number>();
  for (const r of shown) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.quantity);

  function download(format: ExportFormat) {
    return exportData<WasteRecord>(format, {
      filename: `agrisync-waste-${fileDate()}`,
      title: "Waste records",
      subtitle: [`${shown.length} records${query.trim() ? ` · Search: "${query.trim()}"` : ""}`, generatedAt()],
      sheetName: "Waste",
      rows: shown,
      columns: [
        { header: "Wasted on", csvHeader: "wasted_on", value: (r) => localDay(r.wastedAt), width: 12 },
        { header: "Lot code", csvHeader: "lot_code", value: (r) => r.lotCode, width: 20 },
        { header: "Product", csvHeader: "product", value: (r) => r.product, width: 20 },
        { header: "Category", csvHeader: "category", value: (r) => r.category ?? "", width: 16 },
        { header: "Quantity", csvHeader: "quantity", value: (r) => r.quantity, type: "number", width: 10 },
        { header: "Unit", csvHeader: "unit", value: (r) => r.unit, width: 8 },
        { header: "Reason", csvHeader: "reason", value: (r) => r.reason ?? "", width: 24 },
        { header: "Best before", csvHeader: "best_before", value: (r) => r.bestBefore ?? "", width: 12 },
        { header: "Stocked", csvHeader: "stocked", value: (r) => r.stockedAt ?? "", width: 12 },
        { header: "Supplier", csvHeader: "supplier", value: (r) => r.supplierName, width: 20 },
      ],
      totals: ["quantity"],
    });
  }

  return (
    <>
      <SectionCard
        flush
        title={
          <span className="flex align-items-center gap-2">
            Waste <Tag value={String(records.length)} severity={records.length ? "danger" : "secondary"} rounded />
          </span>
        }
        actions={
          <>
            <IconField iconPosition="left">
              <InputIcon className="pi pi-search" />
              <InputText value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Lot, product, reason or supplier" aria-label="Search waste" className="p-inputtext-sm" />
            </IconField>
            <Button type="button" label="Download" icon="pi pi-download" outlined size="small" disabled={!shown.length} onClick={() => setDownloading(true)} />
          </>
        }
      >
        <div className="px-4 pt-3 flex align-items-center justify-content-between gap-3 flex-wrap">
          <p className="m-0 text-color-secondary">Stock moved to waste (e.g. past best-before) or discarded from a lot.</p>
          {totals.size > 0 && <span className="font-medium">{[...totals].map(([u, q]) => `${formatQty(q)} ${u}`).join(" + ")} wasted</span>}
        </div>
        <DataTable
          value={shown}
          dataKey="id"
          className="app-table mt-2"
          emptyMessage={records.length ? "No waste records match your search." : "Nothing wasted yet."}
        >
          <Column
            header="Wasted on"
            body={(r: WasteRecord) => (
              <span className="white-space-nowrap" suppressHydrationWarning>
                {formatDue(localDay(r.wastedAt), true)}
              </span>
            )}
          />
          <Column header="Lot" body={(r: WasteRecord) => <span className="font-semibold white-space-nowrap" style={MONO}>{r.lotCode}</span>} />
          <Column
            header="Product"
            body={(r: WasteRecord) => (
              <div className="flex flex-column">
                <span className="font-medium">{r.product}</span>
                <small className="text-color-secondary">{r.category ?? "Uncategorized"}</small>
              </div>
            )}
          />
          <Column header="Quantity" body={(r: WasteRecord) => <span className="font-semibold text-red-500 white-space-nowrap">{formatQty(r.quantity)} {r.unit}</span>} />
          <Column header="Reason" body={(r: WasteRecord) => r.reason ?? <span className="text-color-secondary">—</span>} />
          <Column header="Quality" body={(r: WasteRecord) => (r.quality ? <Tag value={QUALITY_LABELS[r.quality]} severity={QUALITY_SEVERITY[r.quality]} /> : "—")} />
          <Column header="Best before" body={(r: WasteRecord) => <span className="white-space-nowrap">{r.bestBefore ? formatDue(r.bestBefore, true) : "—"}</span>} />
          <Column header="Supplier" field="supplierName" />
        </DataTable>
      </SectionCard>

      {downloading && (
        <ExportDialog title="Download waste records" rowCount={shown.length} noun="records" onExport={download} onClose={() => setDownloading(false)}>
          {query.trim() && <small className="text-color-secondary">Only the records matching your search are included.</small>}
        </ExportDialog>
      )}
    </>
  );
}
