import { formatLkr, type MarketBalance, type MarketProductInsight } from "@/lib/types";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

// Shared pieces for showing a product's market balance: Insights → Market and the Market's Products tab.

export const COLORS = {
  forSale: "var(--green-500)",
  coming: "var(--blue-400)",
  missing: "var(--red-400)",
  producers: "var(--teal-500)",
  sellers: "var(--indigo-400)",
  buyers: "var(--orange-400)",
};

export const BALANCE: Record<MarketBalance, { label: string; severity: "danger" | "warning" | "success" | "info"; hint: string }> = {
  SHORT: { label: "Short", severity: "danger", hint: "Not enough, even with what's coming" },
  COVERED_LATER: { label: "Covered later", severity: "warning", hint: "Enough once coming supply arrives" },
  COVERED: { label: "Covered", severity: "success", hint: "Enough for sale right now" },
  NO_DEMAND: { label: "Supply only", severity: "info", hint: "For sale or coming, but nobody is asking" },
};

export const q = (n: number, unit: string) => `${formatQty(n)} ${unit}`;
export const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
export const priceRange = (p: MarketProductInsight["price"]) =>
  !p ? null : p.min === p.max ? formatLkr(p.min) : `${formatLkr(p.min)} – ${formatLkr(p.max)}`;

/** A one-line, plain-words verdict for a product: "Short by 50 kg", "Covered from 13 Dec", ... */
export function verdict(p: MarketProductInsight): string {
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

export function Legend({ parts }: { parts: [string, string][] }) {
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
export function CoverBar({ p }: { p: MarketProductInsight }) {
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
