"use client";

import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable, type DataTableExpandedRows } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { type ReactNode, useMemo, useState } from "react";
import type { StockLot } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { daysLeftLabel, printLotLabel, QUALITY_LABELS, QUALITY_SEVERITY, STATE_LABELS, STATE_SEVERITY } from "./stock-utils";

/** A list of lots: in stock (with check / discard actions) or history (read-only). Expand a row for its full record. */
export function LotsTable({
  lots,
  title,
  emptyMessage,
  onInspect,
  onDiscard,
  onSell,
  onCopied,
}: {
  lots: StockLot[];
  title: ReactNode;
  emptyMessage: string;
  /** Quality check (left out for read-only lists). */
  onInspect?: (lot: StockLot) => void;
  /** Move all or part of the lot to waste. */
  onDiscard?: (lot: StockLot) => void;
  /** Post stock from the lot to the market (inspected lots within best-before). */
  onSell?: (lot: StockLot) => void;
  onCopied?: (code: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<DataTableExpandedRows>({});
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return lots;
    return lots.filter((l) => [l.code, l.product, l.category ?? "", l.supplierName].some((s) => s.toLowerCase().includes(q)));
  }, [lots, query]);

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      onCopied?.(code);
    } catch {
      /* Clipboard blocked: the code is on screen anyway. */
    }
  }

  return (
    <SectionCard
      title={title}
      flush
      actions={
        <IconField iconPosition="left">
          <InputIcon className="pi pi-search" />
          <InputText value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Code, product or supplier" aria-label="Search lots" className="p-inputtext-sm" />
        </IconField>
      }
    >
      <DataTable
        value={shown}
        dataKey="id"
        className="app-table app-table-compact"
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        rowExpansionTemplate={(l: StockLot) => <LotDetail lot={l} />}
        emptyMessage={lots.length ? "No lots match your search." : emptyMessage}
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header="Code"
          body={(l: StockLot) => (
            <div className="flex flex-column align-items-start">
              <span className="font-semibold white-space-nowrap" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>
                {l.code}
              </span>
              <span className="flex gap-2 mt-1">
                <Button type="button" icon="pi pi-copy" label="Copy" text size="small" className="p-0 text-sm" aria-label={`Copy ${l.code}`} onClick={() => copy(l.code)} />
                <Button type="button" icon="pi pi-print" label="Label" text size="small" className="p-0 text-sm" aria-label={`Print label for ${l.code}`} onClick={() => printLotLabel(l)} />
              </span>
            </div>
          )}
        />
        <Column
          header="Product"
          body={(l: StockLot) => (
            <div className="flex flex-column">
              <span className="font-medium">{l.product}</span>
              <small className="text-color-secondary">
                {l.category ?? "Uncategorized"} · {l.supplierName}
                {l.manual && <> · <i className="pi pi-pencil text-xs" title="Added by hand on My stocks" /> added by hand</>}
              </small>
            </div>
          )}
        />
        <Column header="Stocked" body={(l: StockLot) => <span className="white-space-nowrap">{formatDue(l.stockedAt, true)}</span>} />
        <Column header="Quality" body={(l: StockLot) => (l.quality ? <Tag value={QUALITY_LABELS[l.quality]} severity={QUALITY_SEVERITY[l.quality]} /> : <span className="text-color-secondary">—</span>)} />
        <Column
          header="Best before"
          body={(l: StockLot) =>
            l.bestBefore ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{formatDue(l.bestBefore, true)}</span>
                {l.state !== "DEPLETED" && <small className="text-color-secondary">{daysLeftLabel(l.daysLeft)}</small>}
                {l.sellFrom && <small className="text-blue-500">extra from {formatDue(l.sellFrom)}</small>}
              </div>
            ) : (
              <span className="text-color-secondary">—</span>
            )
          }
        />
        <Column
          header="Left"
          body={(l: StockLot) => (
            <div className="flex flex-column white-space-nowrap">
              <span>
                <span className="font-semibold">{formatQty(l.remaining)}</span> / {formatQty(l.quantity)} {l.unit}
              </span>
              {l.onMarket > 0 && (
                <small className="text-blue-500">
                  + {formatQty(l.onMarket)} on market
                </small>
              )}
            </div>
          )}
        />
        <Column header="State" body={(l: StockLot) => <Tag value={STATE_LABELS[l.state]} severity={STATE_SEVERITY[l.state]} />} />
        {(onInspect || onDiscard || onSell) && (
          <Column
            header=""
            body={(l: StockLot) => (
              <span className="flex gap-1 justify-content-end white-space-nowrap">
                {onInspect && (
                  <Button
                    type="button"
                    icon="pi pi-verified"
                    // Once checked, an icon is enough; an unchecked lot keeps the full call to action.
                    label={l.quality ? undefined : "Check quality"}
                    size="small"
                    text={!!l.quality}
                    rounded={!!l.quality}
                    title={l.quality ? "Re-check quality" : undefined}
                    aria-label={l.quality ? `Re-check quality of ${l.code}` : undefined}
                    onClick={() => onInspect(l)}
                  />
                )}
                {onSell && l.bestBefore && l.state !== "EXPIRED" && l.remaining > 0 && (
                  <Button
                    type="button"
                    icon="pi pi-megaphone"
                    text
                    rounded
                    size="small"
                    severity={l.state === "EXTRA" ? "info" : "secondary"}
                    aria-label={`Sell ${l.code} on market`}
                    title="Sell on market"
                    onClick={() => onSell(l)}
                  />
                )}
                {onDiscard && (
                  <Button
                    type="button"
                    icon="pi pi-trash"
                    severity="danger"
                    text
                    rounded
                    size="small"
                    aria-label={`Move ${l.code} to waste`}
                    tooltip="Move to waste"
                    tooltipOptions={{ position: "top" }}
                    onClick={() => onDiscard(l)}
                  />
                )}
              </span>
            )}
          />
        )}
      </DataTable>
    </SectionCard>
  );
}

/** Every recorded detail of a lot, and what was taken out of it. */
function LotDetail({ lot }: { lot: StockLot }) {
  const facts: [string, string][] = [
    ["Delivered", `${formatQty(lot.quantity)} ${lot.unit} from ${lot.supplierName} on ${formatDue(lot.stockedAt, true)}`],
    ["Checked by", lot.inspectedBy ?? (lot.inspectedAt ? "—" : "Not checked yet")],
    ["Checked on", lot.inspectedAt ? formatDue(lot.inspectedAt.slice(0, 10), true) : "—"],
    ["Storage", lot.storageLocation ?? "—"],
    ["Temperature", lot.temperatureC !== null ? `${lot.temperatureC} °C` : "—"],
    ["Moisture", lot.moisturePct !== null ? `${lot.moisturePct}%` : "—"],
  ];
  return (
    <div className="grid p-3">
      <div className="col-12 md:col-6">
        <dl className="m-0 grid">
          {facts.map(([k, v]) => (
            <div key={k} className="col-12 flex gap-3 py-1">
              <dt className="text-color-secondary" style={{ minWidth: "7rem" }}>
                {k}
              </dt>
              <dd className="m-0">{v}</dd>
            </div>
          ))}
        </dl>
        {lot.notes && <p className="mt-2 mb-0 line-height-3 white-space-pre-line">{lot.notes}</p>}
      </div>
      <div className="col-12 md:col-6">
        <h3 className="text-base mt-0 mb-2">Taken out</h3>
        {lot.releases.length === 0 ? (
          <p className="m-0 text-color-secondary">Nothing yet.</p>
        ) : (
          <ul className="list-none m-0 p-0 flex flex-column gap-2">
            {lot.releases.map((r) => (
              <li key={r.id} className="flex align-items-center gap-2">
                <Tag
                  value={r.kind === "USED" ? "Used" : r.kind === "MARKET" ? "On market" : "Discarded"}
                  severity={r.kind === "USED" ? "info" : r.kind === "MARKET" ? "success" : "danger"}
                />
                <span>
                  {formatQty(r.quantity)} {lot.unit}
                </span>
                <span className="text-color-secondary">
                  {formatDue(r.releasedAt.slice(0, 10), true)}
                  {r.reason ? ` · ${r.reason}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
