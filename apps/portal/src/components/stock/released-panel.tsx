"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import type { StockAllocation, StockAllocationLine } from "@/lib/types";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { QUALITY_LABELS, QUALITY_SEVERITY } from "./stock-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };
const pad = (n: number) => String(n).padStart(2, "0");

/** "Thu, 3 Dec 2026, 15:42" in the viewer's time zone. */
function formatReleasedAt(iso: string): string {
  const d = new Date(iso);
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return `${formatDue(day, true)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** A plan line with its release, for exports that cover several releases. */
type ExportRow = StockAllocationLine & { release: StockAllocation; step: number };

const rowsOf = (releases: StockAllocation[]): ExportRow[] =>
  releases.flatMap((release) => release.lines.map((l, i) => ({ ...l, release, step: i + 1 })));

/** Downloads the release plan of one release, or of every listed release. */
function exportPlans(format: ExportFormat, releases: StockAllocation[]) {
  const one = releases.length === 1 ? releases[0] : null;
  const subtitle = one
    ? [
        `${one.product}${one.category ? ` (${one.category})` : ""} · needed on ${formatDue(one.neededOn, true)} · released ${formatReleasedAt(one.releasedAt)}`,
        `Needed ${formatQty(one.requested)} ${one.unit} · released ${formatQty(one.covered)} ${one.unit}` +
          (one.shortfall > 0 ? ` · short ${formatQty(one.shortfall)} ${one.unit}` : "") +
          (one.reason ? ` · for: ${one.reason}` : ""),
        generatedAt(),
      ]
    : [`${releases.length} releases`, generatedAt()];
  return exportData<ExportRow>(format, {
    filename: one ? `agrisync-release-plan-${one.code}` : `agrisync-release-plans-${fileDate()}`,
    title: one ? `Release plan ${one.code}` : "Release plans",
    subtitle,
    sheetName: one ? one.code : "Release plans",
    rows: rowsOf(releases),
    columns: [
      ...(one
        ? []
        : [
            { header: "Release", csvHeader: "release", value: (r: ExportRow) => r.release.code, width: 20 },
            { header: "Needed on", csvHeader: "needed_on", value: (r: ExportRow) => r.release.neededOn, width: 12 },
            { header: "Released at", csvHeader: "released_at", value: (r: ExportRow) => formatReleasedAt(r.release.releasedAt), width: 22 },
            { header: "Product", csvHeader: "product", value: (r: ExportRow) => r.release.product, width: 20 },
          ]),
      { header: "Step", csvHeader: "step", value: (r) => r.step, type: "number", width: 6 },
      { header: "Lot code", csvHeader: "lot_code", value: (r) => r.lotCode, width: 20 },
      { header: "Supplier", csvHeader: "supplier", value: (r) => r.supplierName, width: 20 },
      { header: "Stocked", csvHeader: "stocked", value: (r) => r.stockedAt, width: 12 },
      { header: "Quality", csvHeader: "quality", value: (r) => (r.quality ? QUALITY_LABELS[r.quality] : ""), width: 10 },
      { header: "Best before", csvHeader: "best_before", value: (r) => r.bestBefore ?? "", width: 12 },
      { header: "Take", csvHeader: "take", value: (r) => r.take, type: "number", width: 10 },
      { header: "Left in lot", csvHeader: "left_in_lot", value: (r) => r.remainingAfter, type: "number", width: 10 },
      { header: "Unit", csvHeader: "unit", value: (r) => r.release.unit, width: 8 },
    ],
    totals: one ? ["take"] : undefined,
  });
}

/**
 * Every release from stock, newest first. Click a release to see its release plan (the lots used, in order, as they
 * were then); download one plan or all listed plans as CSV, Excel or PDF.
 */
export function ReleasedPanel({
  releases,
  openId,
}: {
  releases: StockAllocation[];
  /** A release to show expanded, e.g. the one just made. */
  openId?: string | null;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<DataTableExpandedRows>(openId ? { [openId]: true } : {});
  const [download, setDownload] = useState<StockAllocation[] | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return releases;
    return releases.filter((r) =>
      [r.code, r.product, r.category ?? "", r.reason ?? "", ...r.lines.map((l) => l.lotCode)].some((s) => s.toLowerCase().includes(q)),
    );
  }, [releases, query]);

  function toggle(id: string) {
    setExpanded((cur) => {
      const next = { ...cur };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    });
  }

  return (
    <>
      <SectionCard
        flush
        title={
          <span className="flex align-items-center gap-2">
            Released stock <Tag value={String(releases.length)} severity={releases.length ? "info" : "secondary"} rounded />
          </span>
        }
        actions={
          <>
            <IconField iconPosition="left">
              <InputIcon className="pi pi-search" />
              <InputText value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Release, product, lot or reason" aria-label="Search releases" className="p-inputtext-sm" />
            </IconField>
            <Button type="button" label="Download all" icon="pi pi-download" outlined size="small" disabled={!shown.length} onClick={() => setDownload(shown)} />
          </>
        }
      >
        <DataTable
          value={shown}
          dataKey="id"
          className="app-table"
          rowClassName={() => "cursor-pointer"}
          expandedRows={expanded}
          onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
          onRowClick={(e) => toggle((e.data as StockAllocation).id)}
          rowExpansionTemplate={(r: StockAllocation) => <PlanDetail release={r} onDownload={() => setDownload([r])} />}
          emptyMessage={releases.length ? "No releases match your search." : "Nothing released yet. Use Allocate to release stock for what you need."}
        >
          <Column expander style={{ width: "3rem" }} />
          <Column header="Release" body={(r: StockAllocation) => <span className="font-semibold white-space-nowrap" style={MONO}>{r.code}</span>} />
          <Column header="Needed on" body={(r: StockAllocation) => <span className="white-space-nowrap font-medium">{formatDue(r.neededOn, true)}</span>} />
          <Column
            header="Released at"
            body={(r: StockAllocation) => (
              <span className="white-space-nowrap text-color-secondary" suppressHydrationWarning>
                {formatReleasedAt(r.releasedAt)}
              </span>
            )}
          />
          <Column
            header="Product"
            body={(r: StockAllocation) => (
              <div className="flex flex-column">
                <span className="font-medium">{r.product}</span>
                <small className="text-color-secondary">{r.category ?? "Uncategorized"}</small>
              </div>
            )}
          />
          <Column
            header="Released"
            body={(r: StockAllocation) => (
              <div className="flex flex-column white-space-nowrap">
                <span className="font-semibold">
                  {formatQty(r.covered)} {r.unit}
                </span>
                {r.shortfall > 0 && <small className="text-orange-500">short {formatQty(r.shortfall)} of {formatQty(r.requested)}</small>}
              </div>
            )}
          />
          <Column header="Lots" body={(r: StockAllocation) => r.lines.length} />
          <Column header="For" body={(r: StockAllocation) => r.reason ?? <span className="text-color-secondary">—</span>} />
          <Column
            header=""
            body={(r: StockAllocation) => (
              <Button
                type="button"
                icon="pi pi-download"
                text
                rounded
                size="small"
                aria-label={`Download release plan ${r.code}`}
                title="Download release plan"
                onClick={(e) => {
                  e.stopPropagation();
                  setDownload([r]);
                }}
              />
            )}
          />
        </DataTable>
      </SectionCard>

      {download && (
        <ExportDialog
          title={download.length === 1 ? `Download release plan ${download[0].code}` : "Download release plans"}
          rowCount={download.reduce((n, r) => n + r.lines.length, 0)}
          noun="plan lines"
          onExport={(format) => exportPlans(format, download)}
          onClose={() => setDownload(null)}
        >
          {download.length > 1 && query.trim() && (
            <small className="text-color-secondary">Only the releases matching your search are included.</small>
          )}
        </ExportDialog>
      )}
    </>
  );
}

/** The release plan: lots in the order they were used (smallest batch first), as they were when released. */
function PlanDetail({ release: r, onDownload }: { release: StockAllocation; onDownload: () => void }) {
  return (
    <div className="p-3 flex flex-column gap-3">
      <div className="flex align-items-center justify-content-between gap-3 flex-wrap">
        <div className="flex align-items-center gap-2 flex-wrap">
          <span className="font-semibold">Release plan</span>
          {r.shortfall === 0 ? (
            <Tag value={`Covered: ${formatQty(r.covered)} ${r.unit}`} severity="success" icon="pi pi-check" />
          ) : (
            <Tag value={`Short by ${formatQty(r.shortfall)} ${r.unit}`} severity="warning" icon="pi pi-exclamation-triangle" />
          )}
          <span className="text-color-secondary">
            Needed {formatQty(r.requested)} {r.unit} on {formatDue(r.neededOn, true)} · from {r.lines.length} lot{r.lines.length === 1 ? "" : "s"}, smallest batch first
          </span>
        </div>
        <Button type="button" label="Download plan" icon="pi pi-download" size="small" outlined onClick={onDownload} />
      </div>
      <DataTable value={r.lines} dataKey="releaseId" className="app-table" size="small">
        <Column header="#" body={(_: StockAllocationLine, o) => o.rowIndex + 1} style={{ width: "3rem" }} />
        <Column header="Lot code" body={(l: StockAllocationLine) => <span className="font-semibold white-space-nowrap" style={MONO}>{l.lotCode}</span>} />
        <Column header="Supplier" field="supplierName" />
        <Column header="Stocked" body={(l: StockAllocationLine) => <span className="white-space-nowrap">{formatDue(l.stockedAt, true)}</span>} />
        <Column header="Quality" body={(l: StockAllocationLine) => (l.quality ? <Tag value={QUALITY_LABELS[l.quality]} severity={QUALITY_SEVERITY[l.quality]} /> : "—")} />
        <Column header="Best before" body={(l: StockAllocationLine) => (l.bestBefore ? <span className="white-space-nowrap">{formatDue(l.bestBefore, true)}</span> : "—")} />
        <Column header="Take" body={(l: StockAllocationLine) => <span className="font-semibold white-space-nowrap">{formatQty(l.take)} {r.unit}</span>} />
        <Column header="Left in lot" body={(l: StockAllocationLine) => (l.remainingAfter !== null ? `${formatQty(l.remainingAfter)} ${r.unit}` : "—")} />
      </DataTable>
    </div>
  );
}
