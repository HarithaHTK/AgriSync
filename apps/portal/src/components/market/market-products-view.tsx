"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import type { MarketBalance, MarketInsights, MarketProductInsight } from "@/lib/types";
import type { MarketTab } from "../offers/offer-utils";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { BALANCE, COLORS, CoverBar, Legend, priceRange, q, verdict } from "./market-balance";

/** Which products to list, kept in `?view=`. "All" comes first in the list, but the default (no param) is DEFAULT_VIEW. */
const VIEWS: { value: string; label: string; hint: string; match: (s: MarketBalance) => boolean }[] = [
  { value: "all", label: "All products", hint: "Every product on the market", match: () => true },
  { value: "needs", label: "Short or coming", hint: "Not enough now: short, or covered only by what's coming", match: (s) => s === "SHORT" || s === "COVERED_LATER" },
  { value: "short", label: "Short", hint: "Not enough, even with what's coming", match: (s) => s === "SHORT" },
  { value: "coming", label: "Covered by coming", hint: "Enough once coming supply arrives", match: (s) => s === "COVERED_LATER" },
  { value: "met", label: "Demand met, stock left", hint: "Enough for sale right now, with some to spare", match: (s) => s === "COVERED" },
  { value: "supply", label: "Stock, no demand", hint: "For sale or coming, but nobody is asking", match: (s) => s === "NO_DEMAND" },
];
const DEFAULT_VIEW = "needs";

/** Most pressing first: short, then covered later, covered, supply only. */
const ORDER: Record<MarketBalance, number> = { SHORT: 0, COVERED_LATER: 1, COVERED: 2, NO_DEMAND: 3 };

const INTRO = {
  BUYER: "Search for a product to see how much is wanted, how much stock is for sale, and what produce is coming.",
  SELLER: "Search for a product to see how much is wanted against the stock and produce already on offer and coming.",
  SUPPLIER: "Search for a product to see how much is wanted against the stock and produce already on offer and coming.",
} as const;

const dash = <span className="text-color-secondary">—</span>;

/**
 * The Market's Products tab: every product on the market with its demand, the stock for sale (from buyers and sellers),
 * the produce for sale now and what's coming, and whether that covers the demand. Lists the products that need supply by
 * default; the other combinations are a filter away.
 */
export function MarketProductsView({
  insights,
  viewer,
  onOpenTab,
}: {
  insights: MarketInsights | null;
  viewer: "BUYER" | "SELLER" | "SUPPLIER";
  onOpenTab?: (tab: MarketTab) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [view, setView] = useState(() => VIEWS.find((v) => v.value === params.get("view"))?.value ?? DEFAULT_VIEW);
  const [search, setSearch] = useState("");
  const products = useMemo(
    () => [...(insights?.products ?? [])].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.product.localeCompare(b.product)),
    [insights],
  );

  if (!insights) {
    return <Message severity="error" text="Could not load the products on the market." className="w-full justify-content-start" />;
  }

  const term = search.trim().toLowerCase();
  const searched = term ? products.filter((p) => `${p.product} ${p.category ?? ""}`.toLowerCase().includes(term)) : products;
  const current = VIEWS.find((v) => v.value === view) ?? VIEWS.find((v) => v.value === DEFAULT_VIEW)!;
  const rows = searched.filter((p) => current.match(p.status));
  const hidden = searched.length - rows.length;

  function choose(next: string) {
    setView(next);
    const query = new URLSearchParams(params.toString());
    if (next === DEFAULT_VIEW) query.delete("view");
    else query.set("view", next);
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  /** A quantity that opens the tab listing those offers, when there's something to see. */
  const jump = (label: string, tab: MarketTab) =>
    onOpenTab ? <Button type="button" label={label} link className="p-0 white-space-nowrap" onClick={() => onOpenTab(tab)} /> : <span className="white-space-nowrap">{label}</span>;

  return (
    <SectionCard title={<span>Products <Tag value={`${products.length} on the market`} severity="info" rounded className="ml-2" /></span>} flush>
      <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{INTRO[viewer]}</p>
      <div className="flex flex-wrap gap-2 px-4 pt-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products or categories" aria-label="Search products" className="w-full" />
        </IconField>
        <Dropdown
          value={view}
          options={VIEWS.map((v) => ({ value: v.value, label: `${v.label} (${searched.filter((p) => v.match(p.status)).length})` }))}
          onChange={(e) => choose(e.value as string)}
          aria-label="Which products to show"
          style={{ minWidth: "14rem" }}
        />
      </div>
      <div className="flex flex-wrap justify-content-between gap-2 px-4 py-3">
        <small className="text-color-secondary">{current.hint}</small>
        <Legend parts={[["For sale now", COLORS.forSale], ["Coming", COLORS.coming], ["Still missing", COLORS.missing]]} />
      </div>
      <DataTable
        value={rows}
        dataKey={(p: MarketProductInsight) => `${p.product}|${p.unit}`}
        className="app-table"
        scrollable
        paginator={rows.length > 15}
        rows={15}
        emptyMessage={
          <div className="flex flex-column align-items-start gap-2">
            <span>{term ? `No products match “${search.trim()}” here.` : "No products here right now."}</span>
            {hidden > 0 && <Button type="button" label={`Show all products (${searched.length})`} link className="p-0" onClick={() => choose("all")} />}
          </div>
        }
      >
        <Column
          header="Product"
          body={(p: MarketProductInsight) => (
            <div className="flex flex-column">
              <span className="font-medium">{p.product}</span>
              <small className="text-color-secondary">{p.category ?? "Uncategorized"}</small>
            </div>
          )}
        />
        <Column
          header="Demand"
          body={(p: MarketProductInsight) =>
            p.needed ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{q(p.needed, p.unit)}</span>
                <small className="text-color-secondary">
                  {p.neededBy ? `by ${formatDue(p.neededBy, true)} · ` : ""}
                  {p.requesters} asking
                </small>
              </div>
            ) : (
              dash
            )
          }
        />
        <Column
          header="Stocks"
          body={(p: MarketProductInsight) => {
            const stock = p.forSaleBy.sellers + p.forSaleBy.buyers;
            return stock ? (
              <div className="flex flex-column align-items-start">
                {jump(q(stock, p.unit), "stocks")}
                <small className="text-color-secondary white-space-nowrap">
                  {[p.forSaleBy.sellers && `${q(p.forSaleBy.sellers, p.unit)} sellers`, p.forSaleBy.buyers && `${q(p.forSaleBy.buyers, p.unit)} buyers`].filter(Boolean).join(" · ")}
                </small>
              </div>
            ) : (
              dash
            );
          }}
        />
        <Column header="Produced" body={(p: MarketProductInsight) => (p.forSaleBy.producers ? jump(q(p.forSaleBy.producers, p.unit), "produced") : dash)} />
        <Column
          header="Coming"
          body={(p: MarketProductInsight) =>
            p.coming ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{q(p.coming, p.unit)}</span>
                <small className="text-color-secondary">
                  {p.nextFrom ? `from ${formatDue(p.nextFrom, true)}` : ""}
                  {p.comingFromProducers > 0 && p.comingFromProducers < p.coming ? ` · ${q(p.comingFromProducers, p.unit)} produced` : ""}
                </small>
              </div>
            ) : (
              dash
            )
          }
        />
        <Column header="Price" body={(p: MarketProductInsight) => (priceRange(p.price) ? <span className="white-space-nowrap">{priceRange(p.price)}</span> : dash)} />
        <Column header="Cover" style={{ minWidth: "9rem" }} body={(p: MarketProductInsight) => <CoverBar p={p} />} />
        <Column
          header="Balance"
          body={(p: MarketProductInsight) => (
            <div className="flex flex-column gap-1 align-items-start">
              <Tag value={BALANCE[p.status].label} severity={BALANCE[p.status].severity} title={BALANCE[p.status].hint} />
              <small className={p.status === "SHORT" ? "text-red-500" : "text-color-secondary"}>{verdict(p)}</small>
            </div>
          )}
        />
      </DataTable>
    </SectionCard>
  );
}
