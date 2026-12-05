"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { Dialog } from "primereact/dialog";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import { apiRequest } from "@/lib/api";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import type { StockAllocation, StockAllocationLine } from "@/lib/types";
import { ExportDialog } from "../export-dialog";
import { FormErrors } from "../form-errors";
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
        ...(one.cancelledAt ? [`Cancelled ${formatReleasedAt(one.cancelledAt)}${one.cancelReason ? `: ${one.cancelReason}` : ""}. The stock went back into the lots.`] : []),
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
      ...(one
        ? []
        : [{ header: "Status", csvHeader: "status", value: (r: ExportRow) => (r.release.cancelledAt ? "Cancelled" : "Released"), width: 10 }]),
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
  onCancelled,
}: {
  releases: StockAllocation[];
  /** A release to show expanded, e.g. the one just made. */
  openId?: string | null;
  /** After a release was cancelled (its stock went back into the lots). */
  onCancelled: (detail: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<DataTableExpandedRows>(openId ? { [openId]: true } : {});
  const [download, setDownload] = useState<StockAllocation[] | null>(null);
  const [cancelling, setCancelling] = useState<StockAllocation | null>(null);
  const active = releases.filter((r) => !r.cancelledAt).length;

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
            Released stock <Tag value={String(active)} severity={active ? "info" : "secondary"} rounded title={`${active} active, ${releases.length - active} cancelled`} />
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
          rowClassName={(r: StockAllocation) => `cursor-pointer${r.cancelledAt ? " app-cancelled-row" : ""}`}
          expandedRows={expanded}
          onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
          onRowClick={(e) => toggle((e.data as StockAllocation).id)}
          rowExpansionTemplate={(r: StockAllocation) => <PlanDetail release={r} onDownload={() => setDownload([r])} onCancel={() => setCancelling(r)} />}
          emptyMessage={releases.length ? "No releases match your search." : "Nothing released yet. Use Allocate to release stock for what you need."}
        >
          <Column expander style={{ width: "3rem" }} />
          <Column
            header="Release"
            body={(r: StockAllocation) => (
              <div className="flex flex-column align-items-start gap-1">
                <span className="font-semibold white-space-nowrap" style={MONO}>
                  {r.code}
                </span>
                {r.cancelledAt && <Tag value="Cancelled" severity="secondary" icon="pi pi-undo" />}
              </div>
            )}
          />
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
              <span className="flex justify-content-end white-space-nowrap">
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
                {!r.cancelledAt && (
                  <Button
                    type="button"
                    icon="pi pi-undo"
                    text
                    rounded
                    size="small"
                    severity="danger"
                    aria-label={`Cancel release ${r.code}`}
                    title="Cancel release (put the stock back)"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCancelling(r);
                    }}
                  />
                )}
              </span>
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

      {cancelling && (
        <CancelReleaseDialog
          release={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={(r) => {
            setCancelling(null);
            onCancelled(`Cancelled ${r.code}: ${formatQty(r.covered)} ${r.unit} of ${r.product} is back in stock.`);
          }}
        />
      )}
    </>
  );
}

/** The release plan: lots in the order they were used (earliest best-before first), as they were when released. */
function PlanDetail({ release: r, onDownload, onCancel }: { release: StockAllocation; onDownload: () => void; onCancel: () => void }) {
  return (
    <div className="p-3 flex flex-column gap-3">
      {r.cancelledAt && (
        <Message
          severity="secondary"
          className="w-full justify-content-start"
          icon="pi pi-undo"
          text={`Cancelled ${formatReleasedAt(r.cancelledAt)}${r.cancelReason ? `: ${r.cancelReason}` : ""}. The stock below went back into its lots.`}
        />
      )}
      <div className="flex align-items-center justify-content-between gap-3 flex-wrap">
        <div className="flex align-items-center gap-2 flex-wrap">
          <span className="font-semibold">Release plan</span>
          {r.shortfall === 0 ? (
            <Tag value={`Covered: ${formatQty(r.covered)} ${r.unit}`} severity="success" icon="pi pi-check" />
          ) : (
            <Tag value={`Short by ${formatQty(r.shortfall)} ${r.unit}`} severity="warning" icon="pi pi-exclamation-triangle" />
          )}
          <span className="text-color-secondary">
            Needed {formatQty(r.requested)} {r.unit} on {formatDue(r.neededOn, true)} · from {r.lines.length} lot{r.lines.length === 1 ? "" : "s"}, earliest best-before first
          </span>
        </div>
        <span className="flex gap-2">
          {!r.cancelledAt && <Button type="button" label="Cancel release" icon="pi pi-undo" size="small" severity="danger" outlined onClick={onCancel} />}
          <Button type="button" label="Download plan" icon="pi pi-download" size="small" outlined onClick={onDownload} />
        </span>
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

/** Confirms cancelling a release: lists the lots that get their stock back. */
function CancelReleaseDialog({
  release: r,
  onClose,
  onCancelled,
}: {
  release: StockAllocation;
  onClose: () => void;
  onCancelled: (r: StockAllocation) => void;
}) {
  const [reason, setReason] = useState("Released by mistake");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function cancel() {
    setBusy(true);
    const result = await apiRequest<StockAllocation>("POST", `/api/stock/allocations/${r.id}/cancel`, { reason: reason.trim() || undefined });
    setBusy(false);
    if (result.ok) onCancelled(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "32rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Cancel release ${r.code}?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Keep it" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label="Cancel release" icon="pi pi-undo" severity="danger" loading={busy} onClick={cancel} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          {formatQty(r.covered)} {r.unit} of {r.product} goes back into stock:
        </p>
        <ul className="m-0 pl-4 flex flex-column gap-1">
          {r.lines.map((l) => (
            <li key={l.releaseId}>
              <span className="font-semibold" style={MONO}>
                {l.lotCode}
              </span>{" "}
              +{formatQty(l.take)} {r.unit}
            </li>
          ))}
        </ul>
        <small className="text-color-secondary line-height-3">
          The release stays listed, marked cancelled. Lots past best-before still go back, so check In stock afterwards.
        </small>
        <div className="flex flex-column gap-2">
          <label htmlFor="cancel-reason">Reason (optional)</label>
          <InputText id="cancel-reason" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </div>
      </div>
    </Dialog>
  );
}
