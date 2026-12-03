"use client";

import Link from "next/link";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { formatLkr, type IncomingSupply } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const SECTIONS = [
  {
    status: "AGREED" as const,
    title: "Agreed · coming soon",
    hint: "Confirmed with the supplier. Expect it in stock around the day shown.",
    severity: "info" as const,
    empty: "Nothing agreed yet. Mark a pending supply Agreed under Supply & demand once the supplier confirms.",
  },
  {
    status: "PENDING" as const,
    title: "Pending · may come",
    hint: "Requests you accepted. They may come in the future, but aren't confirmed yet.",
    severity: "secondary" as const,
    empty: "No pending supplies. Accept a supplier's request under Supply & demand.",
  },
];

/** Accepted supplies on their way. Once marked Supplied (delivered), each becomes a lot In stock. */
export function IncomingPanel({ incoming }: { incoming: IncomingSupply[] }) {
  return (
    <div className="flex flex-column gap-3">
      {SECTIONS.map((s) => {
        const rows = incoming.filter((r) => r.status === s.status);
        const totals = new Map<string, number>();
        for (const r of rows) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.quantity);
        return (
          <SectionCard
            key={s.status}
            flush
            title={
              <span className="flex align-items-center gap-2">
                {s.title} <Tag value={String(rows.length)} severity={rows.length ? s.severity : "secondary"} rounded />
              </span>
            }
            actions={
              <Link href="/dashboard/supply-demand">
                <Button type="button" label="Supply & demand" icon="pi pi-arrow-right" iconPos="right" text size="small" />
              </Link>
            }
          >
            <p className="px-4 pt-3 m-0 text-color-secondary">{s.hint}</p>
            <DataTable value={rows} dataKey="id" className="app-table mt-2" emptyMessage={s.empty}>
              <Column
                header="Product"
                body={(r: IncomingSupply) => (
                  <div className="flex flex-column">
                    <span className="font-medium">{r.product}</span>
                    <small className="text-color-secondary">{r.category ?? "Uncategorized"}</small>
                  </div>
                )}
              />
              <Column header="Supplier" field="supplierName" />
              <Column header="Expected" body={(r: IncomingSupply) => <span className="white-space-nowrap">{formatDue(r.date, true)}</span>} />
              <Column header="Quantity" body={(r: IncomingSupply) => `${formatQty(r.quantity)} ${r.unit}`} />
              <Column header="Unit price" body={(r: IncomingSupply) => (r.unitPrice !== null ? formatLkr(r.unitPrice) : "—")} />
            </DataTable>
          </SectionCard>
        );
      })}
    </div>
  );
}
