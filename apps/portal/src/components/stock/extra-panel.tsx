"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useState } from "react";
import type { StockLot } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";
import { daysLeftLabel } from "./stock-utils";

const MONO = { fontFamily: "ui-monospace, Menlo, monospace" };

const VIEWS = [
  {
    value: "sell",
    label: "Ready to sell",
    icon: "pi pi-megaphone",
    severity: "info" as const,
    hint: "Lots past their extra-from day and still within best-before. Post them to the market; they're on sale until best-before. Manage what you've posted (requests, take back) under On market.",
    empty: "No extra stock yet. Set an extra-from day in a lot's quality check to mark when it becomes extra.",
  },
  {
    value: "expired",
    label: "Past best-before",
    icon: "pi pi-exclamation-triangle",
    severity: "danger" as const,
    hint: "These can't be used or sold any more. Move them to waste so they're recorded under the Waste tab.",
    empty: "Nothing is past best-before.",
  },
] as const;
type View = (typeof VIEWS)[number]["value"];

/**
 * Extra stock: lots whose extra-from day is reached (sell them on the market) and lots past best-before (move them to
 * waste). What's posted from stock is managed under On market (requests, edits, take back). The toggle is kept in
 * `?view=`.
 */
export function ExtraPanel({
  lots,
  onSell,
  onWaste,
}: {
  /** In-stock lots (remaining > 0). */
  lots: StockLot[];
  onSell: (lot: StockLot) => void;
  onWaste: (lot: StockLot) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const extra = lots.filter((l) => l.state === "EXTRA");
  const expired = lots.filter((l) => l.state === "EXPIRED");
  const counts: Record<View, number> = { sell: extra.length, expired: expired.length };
  const [view, setView] = useState<View>(() => {
    const fromUrl = VIEWS.find((v) => v.value === params.get("view"));
    if (fromUrl) return fromUrl.value;
    return !extra.length && expired.length ? "expired" : "sell";
  });
  const current = VIEWS.find((v) => v.value === view)!;

  function choose(next: View) {
    setView(next);
    const query = new URLSearchParams(params.toString());
    query.set("view", next);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  const productCell = (l: { product: string; category: string | null }) => (
    <div className="flex flex-column">
      <span className="font-medium">{l.product}</span>
      <small className="text-color-secondary">{l.category ?? "Uncategorized"}</small>
    </div>
  );
  const codeCell = (code: string | null) => (
    <span className="font-semibold white-space-nowrap" style={MONO}>
      {code ?? "—"}
    </span>
  );

  return (
    <>
      <SectionCard
        flush
        title={
          <SelectButton
            value={view}
            options={[...VIEWS]}
            optionValue="value"
            optionLabel="label"
            allowEmpty={false}
            onChange={(e) => choose(e.value as View)}
            itemTemplate={(v: (typeof VIEWS)[number]) => (
              <span className="flex align-items-center gap-2">
                <i className={v.icon} />
                {v.label}
                <Tag value={String(counts[v.value])} severity={counts[v.value] ? v.severity : "secondary"} rounded />
              </span>
            )}
            aria-label="Show extra stock or stock past best-before"
          />
        }
      >
        <p className="px-4 pt-3 m-0 text-color-secondary">{current.hint}</p>

        {view === "sell" && (
          <DataTable value={extra} dataKey="id" className="app-table mt-2" emptyMessage={current.empty}>
            <Column header="Code" body={(l: StockLot) => codeCell(l.code)} />
            <Column header="Product" body={productCell} />
            <Column header="Extra from" body={(l: StockLot) => <span className="white-space-nowrap">{formatDue(l.sellFrom!, true)}</span>} />
            <Column
              header="Best before"
              body={(l: StockLot) => (
                <div className="flex flex-column white-space-nowrap">
                  <span>{formatDue(l.bestBefore!, true)}</span>
                  <small className="text-color-secondary">{daysLeftLabel(l.daysLeft)}</small>
                </div>
              )}
            />
            <Column
              header="Left"
              body={(l: StockLot) => (
                <div className="flex flex-column white-space-nowrap">
                  <span className="font-semibold">
                    {formatQty(l.remaining)} {l.unit}
                  </span>
                  {l.onMarket > 0 && <small className="text-blue-500">+ {formatQty(l.onMarket)} on market</small>}
                </div>
              )}
            />
            <Column
              header=""
              body={(l: StockLot) => <Button type="button" label="Sell on market" icon="pi pi-megaphone" size="small" onClick={() => onSell(l)} />}
            />
          </DataTable>
        )}

        {view === "expired" && (
          <DataTable value={expired} dataKey="id" className="app-table mt-2" emptyMessage={current.empty}>
            <Column header="Code" body={(l: StockLot) => codeCell(l.code)} />
            <Column header="Product" body={productCell} />
            <Column
              header="Supplier"
              body={(l: StockLot) => (
                <span className="flex flex-column">
                  <span>{l.supplierName}</span>
                  {l.manual && <small className="text-color-secondary">Added by hand</small>}
                </span>
              )}
            />
            <Column
              header="Best before"
              body={(l: StockLot) => (
                <div className="flex flex-column white-space-nowrap">
                  <span>{formatDue(l.bestBefore!, true)}</span>
                  <small className="text-red-500">{daysLeftLabel(l.daysLeft)}</small>
                </div>
              )}
            />
            <Column header="Left" body={(l: StockLot) => <span className="font-semibold white-space-nowrap">{formatQty(l.remaining)} {l.unit}</span>} />
            <Column
              header=""
              body={(l: StockLot) => <Button type="button" label="Move to waste" icon="pi pi-trash" size="small" severity="danger" outlined onClick={() => onWaste(l)} />}
            />
          </DataTable>
        )}

      </SectionCard>

    </>
  );
}
