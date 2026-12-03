"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { apiRequest } from "@/lib/api";
import { formatLkr, type StockLot, type StockMarketPost } from "@/lib/types";
import { FormErrors } from "../form-errors";
import { audienceLabel } from "../market/audience-picker";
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
    hint: "Lots past their extra-from day and still within best-before. Post them to the market; they're on sale until best-before.",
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
  {
    value: "market",
    label: "On market from stock",
    icon: "pi pi-shop",
    severity: "success" as const,
    hint: "Stock you posted to the market from lots. Take back what hasn't sold and it goes back into its lot.",
    empty: "Nothing posted from stock yet. Use Sell on market here or on In stock.",
  },
] as const;
type View = (typeof VIEWS)[number]["value"];

/**
 * Extra stock: lots whose extra-from day is reached (sell them on the market), lots past best-before (move them to
 * waste) and what's on the market from stock (take back what doesn't sell). The toggle is kept in `?view=`.
 */
export function ExtraPanel({
  lots,
  posts,
  onSell,
  onWaste,
  onChanged,
}: {
  /** In-stock lots (remaining > 0). */
  lots: StockLot[];
  posts: StockMarketPost[];
  onSell: (lot: StockLot) => void;
  onWaste: (lot: StockLot) => void;
  onChanged: (detail: string) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const extra = lots.filter((l) => l.state === "EXTRA");
  const expired = lots.filter((l) => l.state === "EXPIRED");
  const live = posts.filter((p) => p.available > 0);
  const counts: Record<View, number> = { sell: extra.length, expired: expired.length, market: live.length };
  const [view, setView] = useState<View>(() => {
    const fromUrl = VIEWS.find((v) => v.value === params.get("view"));
    if (fromUrl) return fromUrl.value;
    return extra.length ? "sell" : expired.length ? "expired" : live.length ? "market" : "sell";
  });
  const [takingBack, setTakingBack] = useState<StockMarketPost | null>(null);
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
            aria-label="Show extra stock, stock past best-before, or stock on the market"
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
            <Column header="Supplier" field="supplierName" />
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

        {view === "market" && (
          <DataTable value={posts} dataKey="offerId" className="app-table mt-2" emptyMessage={current.empty}>
            <Column header="Lot" body={(p: StockMarketPost) => codeCell(p.lotCode)} />
            <Column header="Product" body={productCell} />
            <Column
              header="Posted / sold / left"
              body={(p: StockMarketPost) => (
                <span className="white-space-nowrap">
                  {formatQty(p.quantity)} / {formatQty(p.taken)} / <span className="font-semibold">{formatQty(p.available)}</span> {p.unit}
                </span>
              )}
            />
            <Column header="Price" body={(p: StockMarketPost) => <span className="white-space-nowrap">{formatLkr(p.unitPrice)} / {p.unit}</span>} />
            <Column header="Until" body={(p: StockMarketPost) => <span className="white-space-nowrap">{p.availableUntil ? formatDue(p.availableUntil, true) : "—"}</span>} />
            <Column
              header="Status"
              body={(p: StockMarketPost) => (
                <div className="flex flex-column align-items-start gap-1">
                  <Tag
                    value={p.status === "OPEN" ? `On market · ${audienceLabel(p.visibleTo)}` : p.status === "DRAFT" ? "Off market" : p.available > 0 ? "Closed" : "Sold out"}
                    severity={p.status === "OPEN" ? "success" : "secondary"}
                  />
                  {p.pendingRequests > 0 && <small className="text-orange-500">{p.pendingRequests} request{p.pendingRequests === 1 ? "" : "s"} awaiting you</small>}
                </div>
              )}
            />
            <Column
              header=""
              body={(p: StockMarketPost) =>
                p.available > 0 ? (
                  <Button type="button" label="Take back" icon="pi pi-replay" size="small" outlined onClick={() => setTakingBack(p)} />
                ) : null
              }
            />
          </DataTable>
        )}
      </SectionCard>

      {takingBack && (
        <TakeBackDialog
          post={takingBack}
          onClose={() => setTakingBack(null)}
          onDone={(detail) => {
            setTakingBack(null);
            onChanged(detail);
          }}
        />
      )}
    </>
  );
}

/** Confirms taking back what hasn't sold of a market post; it goes back into its lot. */
function TakeBackDialog({ post: p, onClose, onDone }: { post: StockMarketPost; onClose: () => void; onDone: (detail: string) => void }) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function takeBack() {
    setBusy(true);
    const result = await apiRequest<StockMarketPost | null>("POST", `/api/stock/market/${p.offerId}/take-back`);
    setBusy(false);
    if (result.ok) onDone(`${formatQty(p.available)} ${p.unit} of ${p.product} is back in ${p.lotCode ?? "its lot"}.`);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Take back ${formatQty(p.available)} ${p.unit} of ${p.product}?`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Keep it on the market" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="button" label="Take back" icon="pi pi-replay" loading={busy} onClick={takeBack} />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          The {formatQty(p.available)} {p.unit} that hasn&apos;t sold goes back into {p.lotCode ?? "its lot"}.{" "}
          {p.taken > 0
            ? `The post closes at the ${formatQty(p.taken)} ${p.unit} already sold.`
            : "Nothing has sold, so the post is removed from the market."}
          {p.pendingRequests > 0 && ` ${p.pendingRequests} pending request${p.pendingRequests === 1 ? " is" : "s are"} cancelled.`}
        </p>
      </div>
    </Dialog>
  );
}
