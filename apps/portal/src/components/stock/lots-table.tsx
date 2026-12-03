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
  onCopied,
}: {
  lots: StockLot[];
  title: ReactNode;
  emptyMessage: string;
  /** In-stock actions; left out for history. */
  onInspect?: (lot: StockLot) => void;
  onDiscard?: (lot: StockLot) => void;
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
        className="app-table"
        expandedRows={expanded}
        onRowToggle={(e) => setExpanded(e.data as DataTableExpandedRows)}
        rowExpansionTemplate={(l: StockLot) => <LotDetail lot={l} />}
        emptyMessage={lots.length ? "No lots match your search." : emptyMessage}
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header="Code"
          body={(l: StockLot) => (
            <span className="flex align-items-center gap-1 white-space-nowrap">
              <span className="font-semibold" style={{ fontFamily: "ui-monospace, Menlo, monospace" }}>{l.code}</span>
              <Button type="button" icon="pi pi-copy" text rounded size="small" aria-label={`Copy ${l.code}`} title="Copy code" onClick={() => copy(l.code)} />
              <Button type="button" icon="pi pi-print" text rounded size="small" aria-label={`Print label for ${l.code}`} title="Print label" onClick={() => printLotLabel(l)} />
            </span>
          )}
        />
        <Column
          header="Product"
          body={(l: StockLot) => (
            <div className="flex flex-column">
              <span className="font-medium">{l.product}</span>
              <small className="text-color-secondary">
                {l.category ?? "Uncategorized"} · {l.supplierName}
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
              </div>
            ) : (
              <span className="text-color-secondary">—</span>
            )
          }
        />
        <Column
          header="Left"
          body={(l: StockLot) => (
            <span className="white-space-nowrap">
              <span className="font-semibold">{formatQty(l.remaining)}</span> / {formatQty(l.quantity)} {l.unit}
            </span>
          )}
        />
        <Column header="State" body={(l: StockLot) => <Tag value={STATE_LABELS[l.state]} severity={STATE_SEVERITY[l.state]} />} />
        {(onInspect || onDiscard) && (
          <Column
            header=""
            body={(l: StockLot) => (
              <span className="flex gap-1 justify-content-end white-space-nowrap">
                {onInspect && (
                  <Button
                    type="button"
                    icon="pi pi-verified"
                    label={l.quality ? "Re-check" : "Check quality"}
                    size="small"
                    outlined={!!l.quality}
                    onClick={() => onInspect(l)}
                  />
                )}
                {onDiscard && <Button type="button" icon="pi pi-trash" severity="danger" text rounded size="small" aria-label="Discard" title="Discard" onClick={() => onDiscard(l)} />}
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
                <Tag value={r.kind === "USED" ? "Used" : "Discarded"} severity={r.kind === "USED" ? "info" : "danger"} />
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
