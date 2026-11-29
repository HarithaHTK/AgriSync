import type { Demand } from "@/lib/types";
import { formatQty } from "./demand-utils";

const qtyWithUnit = (n: number, unit: string) => `${formatQty(n)} ${unit}`;

const BAR_COLORS = { supplied: "var(--green-500)", agreed: "var(--blue-400)", pending: "var(--surface-400)" };

/** Stacked bar of supplied / agreed / pending against the demand, with "Supplied 30 · Agreed 20 · Pending 10 of 100 kg". */
export function Progress({ d }: { d: Pick<Demand, "supplied" | "agreed" | "pending" | "quantity" | "unit"> }) {
  const total = Math.max(d.quantity, d.supplied + d.agreed + d.pending) || 1;
  const parts = (["supplied", "agreed", "pending"] as const).filter((k) => d[k] > 0);
  return (
    <span className="flex flex-column gap-1" style={{ minWidth: "11rem" }}>
      <span className="line-height-3">
        {parts.length ? (
          parts.map((k, i) => (
            <span key={k}>
              {i > 0 && <span className="text-color-secondary"> · </span>}
              <span className="text-color-secondary">{k === "supplied" ? "Supplied" : k === "agreed" ? "Agreed" : "Pending"} </span>
              {formatQty(d[k])}
            </span>
          ))
        ) : (
          <span className="text-color-secondary">Nothing arranged</span>
        )}
        <span className="text-color-secondary"> of {qtyWithUnit(d.quantity, d.unit)}</span>
      </span>
      <span
        className="flex overflow-hidden border-round"
        style={{ height: "0.4rem", background: "var(--surface-200)" }}
        role="img"
        aria-label={`${formatQty(d.supplied)} supplied, ${formatQty(d.agreed)} agreed, ${formatQty(d.pending)} pending of ${qtyWithUnit(d.quantity, d.unit)}`}
      >
        {parts.map((k) => (
          <span key={k} style={{ width: `${(d[k] / total) * 100}%`, background: BAR_COLORS[k] }} />
        ))}
      </span>
    </span>
  );
}

