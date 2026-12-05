import type { SellerOrder } from "@/lib/types";
import { formatQty } from "../supply-demand/demand-utils";

/**
 * Stacked bar of stock from the seller's lots / received pieces / assigned (not yet received) against the order,
 * e.g. "From stock 10 · Received 20 · Assigned 30 of 100 kg".
 */
export function AssignProgress({ o }: { o: Pick<SellerOrder, "quantity" | "assigned" | "received" | "unit"> & { fromStock?: number } }) {
  const total = Math.max(o.quantity, o.assigned) || 1;
  const fromStock = o.fromStock ?? 0;
  const waiting = Math.max(0, o.assigned - o.received);
  const parts = [
    { key: "From stock", value: fromStock, color: "var(--teal-600)" },
    { key: "Received", value: Math.max(0, o.received - fromStock), color: "var(--green-500)" },
    { key: "Assigned", value: waiting, color: "var(--blue-400)" },
  ].filter((p) => p.value > 0);
  return (
    <span className="flex flex-column gap-1" style={{ minWidth: "11rem" }}>
      <span className="line-height-3">
        {parts.length ? (
          parts.map((p, i) => (
            <span key={p.key}>
              {i > 0 && <span className="text-color-secondary"> · </span>}
              <span className="text-color-secondary">{p.key} </span>
              {formatQty(p.value)}
            </span>
          ))
        ) : (
          <span className="text-color-secondary">No suppliers yet</span>
        )}
        <span className="text-color-secondary">
          {" "}
          of {formatQty(o.quantity)} {o.unit}
        </span>
      </span>
      <span
        className="flex overflow-hidden border-round"
        style={{ height: "0.4rem", background: "var(--surface-200)" }}
        role="img"
        aria-label={`${formatQty(o.received)} received, ${formatQty(waiting)} assigned and not yet received, of ${formatQty(o.quantity)} ${o.unit}`}
      >
        {parts.map((p) => (
          <span key={p.key} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
      </span>
    </span>
  );
}
