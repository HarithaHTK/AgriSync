"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Message } from "primereact/message";
import { SelectButton } from "primereact/selectbutton";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { type ReactNode, useState } from "react";
import { formatLkr, type MarketBalance, type MarketInsights, type MarketProductInsight, type MarketWeekLine } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const MARKET_HREF = "/dashboard/market";

const COLORS = {
  forSale: "var(--green-500)",
  coming: "var(--blue-400)",
  missing: "var(--red-400)",
  producers: "var(--teal-500)",
  sellers: "var(--indigo-400)",
  buyers: "var(--orange-400)",
};

const BALANCE: Record<MarketBalance, { label: string; severity: "danger" | "warning" | "success" | "info"; hint: string }> = {
  SHORT: { label: "Short", severity: "danger", hint: "Not enough, even with what's coming" },
  COVERED_LATER: { label: "Covered later", severity: "warning", hint: "Enough once coming supply arrives" },
  COVERED: { label: "Covered", severity: "success", hint: "Enough for sale right now" },
  NO_DEMAND: { label: "Supply only", severity: "info", hint: "For sale or coming, but nobody is asking" },
};

const VIEWS = [
  { value: "all", label: "All" },
  { value: "SHORT", label: "Short" },
  { value: "COVERED_LATER", label: "Covered later" },
  { value: "COVERED", label: "Covered" },
  { value: "NO_DEMAND", label: "Supply only" },
] as const;
type View = (typeof VIEWS)[number]["value"];

/** Tabs under the cards, kept in `?tab=`; the first one is the default (no param). */
const TABS = [
  { value: "products", label: "By product", icon: "pi pi-list" },
  { value: "weeks", label: "Week by week", icon: "pi pi-calendar" },
  { value: "suppliers", label: "Who supplies", icon: "pi pi-users" },
] as const;
type Tab = (typeof TABS)[number]["value"];

const q = (n: number, unit: string) => `${formatQty(n)} ${unit}`;
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const priceRange = (p: MarketProductInsight["price"]) =>
  !p ? null : p.min === p.max ? formatLkr(p.min) : `${formatLkr(p.min)} – ${formatLkr(p.max)}`;

/** A one-line, plain-words verdict for a product: "Short by 50 kg", "Covered from 13 Dec", ... */
function verdict(p: MarketProductInsight): string {
  switch (p.status) {
    case "SHORT":
      return `Short by ${q(-p.balance, p.unit)}`;
    case "COVERED_LATER":
      return p.nextFrom ? `Covered once supply arrives (from ${formatDue(p.nextFrom, true)})` : "Covered once supply arrives";
    case "COVERED":
      return `Covered, ${q(p.forSale - p.needed, p.unit)} spare for sale`;
    default:
      return "Nobody asking yet";
  }
}

/**
 * Insights → Market: the whole market the buyer can see, by product. Tiles and cards for what the market needs most,
 * then tabs (kept in `?tab=`) so the long sections never bury each other: the demand-vs-supply balance of every product
 * (filter kept in `?view=`), a week-by-week look at what's coming against what's needed, and who supplies the market.
 */
export function MarketInsightsPanel({ insights }: { insights: MarketInsights }) {
  const { totals, products, weeks } = insights;
  if (products.length === 0) {
    return (
      <Message
        severity="info"
        text="Nothing on the market yet. Demand posts and produce offers show up here, grouped by product, as people post them."
        className="w-full justify-content-start"
      />
    );
  }
  const perUnit = (pick: (u: MarketInsights["totals"]["byUnit"][number]) => number) => {
    const parts = totals.byUnit.filter((u) => pick(u) > 0).map((u) => q(pick(u), u.unit));
    return parts.length ? parts.join(" + ") : "—";
  };
  const needs = products.filter((p) => p.needed > 0);

  return (
    <div className="flex flex-column gap-3">
      <div className="grid">
        <Kpi icon="pi pi-megaphone" label="Products in demand" value={String(totals.productsInDemand)} note={`${totals.demandPosts} open demand post${totals.demandPosts === 1 ? "" : "s"}`} />
        <Kpi
          icon="pi pi-exclamation-triangle"
          label="Short of supply"
          value={String(totals.productsShort)}
          tone={totals.productsShort ? "danger" : undefined}
          note={totals.productsShort ? "Not enough even with what's coming" : "Every need is covered"}
        />
        <Kpi icon="pi pi-inbox" label="Still needed" value={perUnit((u) => u.needed)} note="Not yet arranged with a supplier" />
        <Kpi icon="pi pi-shop" label="For sale now" value={perUnit((u) => u.forSale)} note={`${totals.offersForSale} offer${totals.offersForSale === 1 ? "" : "s"} · ${totals.productsForSale} product${totals.productsForSale === 1 ? "" : "s"}`} />
        <Kpi
          icon="pi pi-truck"
          label="Coming to market"
          value={perUnit((u) => u.coming)}
          note={totals.nextFrom ? `${totals.offersComing} offer${totals.offersComing === 1 ? "" : "s"} · next from ${formatDue(totals.nextFrom, true)}` : "Nothing announced yet"}
        />
      </div>

      <SectionCard
        title="What the market needs"
        actions={
          <Link href={MARKET_HREF}>
            <Button type="button" label="Go to Market" icon="pi pi-arrow-right" iconPos="right" text size="small" />
          </Link>
        }
      >
        {needs.length === 0 ? (
          <Message severity="info" text="Nobody is asking for anything right now." className="w-full justify-content-start" />
        ) : (
          <>
            <Legend parts={[["For sale now", COLORS.forSale], ["Coming", COLORS.coming], ["Still missing", COLORS.missing]]} />
            <div className="grid mt-2">
              {needs.slice(0, 9).map((p) => (
                <div key={`${p.product}|${p.unit}`} className="col-12 md:col-6 xl:col-4">
                  <NeedCard p={p} />
                </div>
              ))}
            </div>
            {needs.length > 9 && <p className="mb-0 text-color-secondary">And {needs.length - 9} more below, under Market balance.</p>}
          </>
        )}
      </SectionCard>

      <MarketTabs products={products} weeks={weeks} />
    </div>
  );
}

function MarketTabs({ products, weeks }: { products: MarketProductInsight[]; weeks: MarketInsights["weeks"] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => TABS.find((t) => t.value === params.get("tab"))?.value ?? "products");
  const counts: Partial<Record<Tab, number>> = {
    products: products.length,
    weeks: weeks.filter((w) => w.coming.length || w.needed.length).length,
  };

  function choose(next: Tab) {
    setTab(next);
    const query = new URLSearchParams(params.toString());
    if (next === "products") query.delete("tab");
    else query.set("tab", next);
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <div>
      <TabView
        activeIndex={TABS.findIndex((t) => t.value === tab)}
        onTabChange={(e) => choose(TABS[e.index].value)}
        className="app-tabs mb-3"
        renderActiveOnly
      >
        {TABS.map((t) => (
          <TabPanel
            key={t.value}
            header={
              <span className="flex align-items-center gap-2">
                <i className={t.icon} />
                {t.label}
                {counts[t.value] !== undefined && <Tag value={String(counts[t.value])} severity={counts[t.value] ? "info" : "secondary"} rounded />}
              </span>
            }
          />
        ))}
      </TabView>
      {tab === "products" && <BalanceTable products={products} />}
      {tab === "weeks" && <Timeline weeks={weeks} />}
      {tab === "suppliers" && <WhoSupplies products={products} />}
    </div>
  );
}

function Kpi({ icon, label, value, note, tone }: { icon: string; label: string; value: string; note: ReactNode; tone?: "danger" }) {
  return (
    <div className="col-12 sm:col-6 xl:col">
      <div className="section-card h-full p-3">
        <div className="flex align-items-center gap-2 text-color-secondary">
          <i className={icon} />
          <span>{label}</span>
        </div>
        <div className={`text-2xl font-semibold mt-2 ${tone === "danger" ? "text-red-500" : ""}`}>{value}</div>
        <small className="text-color-secondary line-height-3">{note}</small>
      </div>
    </div>
  );
}

function Legend({ parts }: { parts: [string, string][] }) {
  return (
    <div className="flex gap-3 flex-wrap text-color-secondary">
      {parts.map(([label, color]) => (
        <span key={label} className="flex align-items-center gap-2">
          <span className="split-swatch" style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  );
}

/** How the need is covered: for sale now, then coming, then what's still missing (sized against the larger of need and supply). */
function CoverBar({ p }: { p: MarketProductInsight }) {
  const fromSale = Math.min(p.forSale, p.needed || p.forSale);
  const fromComing = Math.min(p.coming, Math.max(0, (p.needed || Infinity) - fromSale));
  const missing = Math.max(0, p.needed - fromSale - fromComing);
  const parts = [
    { label: "For sale now", value: fromSale, color: COLORS.forSale },
    { label: "Coming", value: fromComing, color: COLORS.coming },
    { label: "Still missing", value: missing, color: COLORS.missing },
  ];
  const total = parts.reduce((n, x) => n + x.value, 0);
  if (total <= 0) return <div className="split-bar" aria-hidden />;
  return (
    <div className="split-bar" role="img" aria-label={parts.map((x) => `${x.label} ${pct(x.value, total)}%`).join(", ")}>
      {parts
        .filter((x) => x.value > 0)
        .map((x) => (
          <span key={x.label} style={{ width: `${(x.value / total) * 100}%`, background: x.color }} title={`${x.label}: ${q(x.value, p.unit)}`} />
        ))}
    </div>
  );
}

function NeedCard({ p }: { p: MarketProductInsight }) {
  const b = BALANCE[p.status];
  return (
    <div className="section-card h-full p-3 flex flex-column gap-2">
      <div className="flex align-items-start justify-content-between gap-2">
        <div className="flex flex-column">
          <span className="font-semibold text-lg">{p.product}</span>
          <small className="text-color-secondary">{p.category ?? "Uncategorized"}</small>
        </div>
        <Tag value={b.label} severity={b.severity} title={b.hint} />
      </div>
      <div>
        Needs <strong>{q(p.needed, p.unit)}</strong>
        {p.neededBy && <> by {formatDue(p.neededBy, true)}</>}
      </div>
      <CoverBar p={p} />
      <small className={p.status === "SHORT" ? "text-red-500 font-medium" : "text-color-secondary"}>{verdict(p)}</small>
      <div className="flex flex-column gap-1 text-sm text-color-secondary">
        <span>
          <i className="pi pi-shop mr-2" />
          {p.forSale ? `${q(p.forSale, p.unit)} for sale now${priceRange(p.price) ? ` at ${priceRange(p.price)}` : ""}` : "Nothing for sale now"}
        </span>
        <span>
          <i className="pi pi-truck mr-2" />
          {p.coming ? `${q(p.coming, p.unit)} coming${p.nextFrom ? ` from ${formatDue(p.nextFrom, true)}` : ""}` : "Nothing coming yet"}
        </span>
        <span>
          <i className="pi pi-users mr-2" />
          {p.requesters} asking · {p.posts} post{p.posts === 1 ? "" : "s"}
          {p.arranged > 0 && <> · {q(p.arranged, p.unit)} already arranged</>}
        </span>
      </div>
    </div>
  );
}

function BalanceTable({ products }: { products: MarketProductInsight[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [view, setView] = useState<View>(() => VIEWS.find((v) => v.value === params.get("view"))?.value ?? "all");
  const rows = view === "all" ? products : products.filter((p) => p.status === view);

  function choose(next: View) {
    setView(next);
    const query = new URLSearchParams(params.toString());
    if (next === "all") query.delete("view");
    else query.set("view", next);
    const qs = query.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  return (
    <SectionCard
      title="Market balance by product"
      flush
      actions={
        <SelectButton
          value={view}
          options={VIEWS.map((v) => ({ value: v.value, label: `${v.label} (${v.value === "all" ? products.length : products.filter((p) => p.status === v.value).length})` }))}
          allowEmpty={false}
          onChange={(e) => choose(e.value as View)}
          aria-label="Filter products by balance"
        />
      }
    >
      <DataTable value={rows} dataKey={(p: MarketProductInsight) => `${p.product}|${p.unit}`} className="app-table" scrollable paginator={rows.length > 15} rows={15} emptyMessage="No products match.">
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
          header="Needed"
          body={(p: MarketProductInsight) =>
            p.needed ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{q(p.needed, p.unit)}</span>
                <small className="text-color-secondary">
                  {p.neededBy ? `by ${formatDue(p.neededBy, true)}` : ""} · {p.requesters} asking
                </small>
              </div>
            ) : (
              <span className="text-color-secondary">—</span>
            )
          }
        />
        <Column header="Arranged" body={(p: MarketProductInsight) => (p.arranged ? q(p.arranged, p.unit) : <span className="text-color-secondary">—</span>)} />
        <Column
          header="For sale now"
          body={(p: MarketProductInsight) =>
            p.forSale ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{q(p.forSale, p.unit)}</span>
                <small className="text-color-secondary">
                  {priceRange(p.price)} · {p.offers} offer{p.offers === 1 ? "" : "s"}
                </small>
              </div>
            ) : (
              <span className="text-color-secondary">—</span>
            )
          }
        />
        <Column
          header="Coming"
          body={(p: MarketProductInsight) =>
            p.coming ? (
              <div className="flex flex-column white-space-nowrap">
                <span>{q(p.coming, p.unit)}</span>
                <small className="text-color-secondary">{p.nextFrom ? `from ${formatDue(p.nextFrom, true)}` : ""}</small>
              </div>
            ) : (
              <span className="text-color-secondary">—</span>
            )
          }
        />
        <Column header="Cover" style={{ minWidth: "9rem" }} body={(p: MarketProductInsight) => <CoverBar p={p} />} />
        <Column
          header="Balance"
          body={(p: MarketProductInsight) => (
            <div className="flex flex-column gap-1 align-items-start">
              <Tag value={BALANCE[p.status].label} severity={BALANCE[p.status].severity} title={BALANCE[p.status].hint} />
              <small className={`white-space-nowrap ${p.balance < 0 ? "text-red-500" : "text-color-secondary"}`}>
                {p.balance < 0 ? "−" : "+"}
                {q(Math.abs(p.balance), p.unit)}
              </small>
            </div>
          )}
        />
      </DataTable>
    </SectionCard>
  );
}

function WeekLines({ lines, empty, producers }: { lines: MarketWeekLine[]; empty: string; producers?: boolean }) {
  if (!lines.length) return <span className="text-color-secondary">{empty}</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {lines.map((l) => (
        <span key={`${l.product}|${l.unit}`} className="week-chip" title={producers && l.fromProducers ? `${q(l.fromProducers, l.unit)} from producers` : undefined}>
          {producers && l.fromProducers > 0 && <i className="pi pi-sun mr-1" style={{ color: COLORS.producers }} />}
          {l.product} <strong>{q(l.quantity, l.unit)}</strong>
        </span>
      ))}
    </div>
  );
}

function Timeline({ weeks }: { weeks: MarketInsights["weeks"] }) {
  const thisWeek = weeks[0]?.weekStart;
  return (
    <SectionCard title="Coming to market vs needed, week by week" flush>
      <p className="px-4 pt-3 mt-0 mb-2 text-color-secondary">
        What becomes available each week against what's needed by then. Needs already due fall in this week. <i className="pi pi-sun mx-1" style={{ color: COLORS.producers }} />
        marks supply from producers.
      </p>
      <DataTable value={weeks} dataKey="weekStart" className="app-table">
        <Column
          header="Week of"
          body={(w: MarketInsights["weeks"][number]) => (
            <div className="flex flex-column white-space-nowrap">
              <span className="font-medium">{formatDue(w.weekStart, true)}</span>
              {w.weekStart === thisWeek && <small className="text-color-secondary">This week</small>}
            </div>
          )}
        />
        <Column header="Coming to market" body={(w: MarketInsights["weeks"][number]) => <WeekLines lines={w.coming} empty="Nothing announced" producers />} />
        <Column header="Needed" body={(w: MarketInsights["weeks"][number]) => <WeekLines lines={w.needed} empty="Nothing due" />} />
      </DataTable>
    </SectionCard>
  );
}

/** For-sale quantity by who posted it, per unit: producers, sellers, buyers' extra stock. Plus what producers bring next. */
function WhoSupplies({ products }: { products: MarketProductInsight[] }) {
  const units = new Map<string, { producers: number; sellers: number; buyers: number; comingProducers: number; comingOthers: number }>();
  for (const p of products) {
    const u = units.get(p.unit) ?? { producers: 0, sellers: 0, buyers: 0, comingProducers: 0, comingOthers: 0 };
    u.producers += p.forSaleBy.producers;
    u.sellers += p.forSaleBy.sellers;
    u.buyers += p.forSaleBy.buyers;
    u.comingProducers += p.comingFromProducers;
    u.comingOthers += p.coming - p.comingFromProducers;
    units.set(p.unit, u);
  }
  const rows = [...units].filter(([, u]) => u.producers + u.sellers + u.buyers + u.comingProducers + u.comingOthers > 0);
  if (!rows.length) return <Message severity="info" text="Nothing is for sale or coming to market yet." className="w-full justify-content-start" />;
  const roles = [
    { key: "producers", label: "Producers", color: COLORS.producers },
    { key: "sellers", label: "Sellers", color: COLORS.sellers },
    { key: "buyers", label: "Buyers' extra stock", color: COLORS.buyers },
  ] as const;

  return (
    <SectionCard title="Who supplies the market">
      <Legend parts={roles.map((r) => [r.label, r.color])} />
      <div className="flex flex-column gap-3 mt-3">
        {rows.map(([unit, u]) => {
          const total = u.producers + u.sellers + u.buyers;
          return (
            <div key={unit}>
              <div className="flex justify-content-between gap-2 mb-1 flex-wrap">
                <span className="font-medium">For sale now · {q(total, unit)}</span>
                <small className="text-color-secondary">
                  Coming: {q(u.comingProducers, unit)} from producers, {q(u.comingOthers, unit)} from others
                </small>
              </div>
              {total > 0 ? (
                <div className="split-bar" role="img" aria-label={roles.map((r) => `${r.label} ${pct(u[r.key], total)}%`).join(", ")}>
                  {roles
                    .filter((r) => u[r.key] > 0)
                    .map((r) => (
                      <span key={r.key} style={{ width: `${(u[r.key] / total) * 100}%`, background: r.color }} title={`${r.label}: ${q(u[r.key], unit)} (${pct(u[r.key], total)}%)`} />
                    ))}
                </div>
              ) : (
                <small className="text-color-secondary">Nothing for sale now in {unit}.</small>
              )}
            </div>
          );
        })}
      </div>
    </SectionCard>
  );
}
