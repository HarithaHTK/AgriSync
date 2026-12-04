"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { SelectButton } from "primereact/selectbutton";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { formatLkr, type IncomingSupply } from "@/lib/types";
import { SectionCard } from "../section-card";
import { formatDue, formatQty } from "../supply-demand/demand-utils";

const SECTIONS = [
  {
    status: "AGREED" as const,
    view: "agreed",
    title: "Agreed · coming soon",
    icon: "pi pi-check-circle",
    hint: "Confirmed with the supplier. Expect it in stock around the day shown.",
    severity: "info" as const,
    empty: "Nothing agreed yet. Mark a pending supply Agreed under Supply & demand once the supplier confirms.",
  },
  {
    status: "PENDING" as const,
    view: "pending",
    title: "Pending · may come",
    icon: "pi pi-clock",
    hint: "Requests you accepted. They may come in the future, but aren't confirmed yet.",
    severity: "warning" as const,
    empty: "No pending supplies. Accept a supplier's request under Supply & demand.",
  },
];
type Section = (typeof SECTIONS)[number];
type Status = Section["status"];

/**
 * Accepted supplies on their way, as two toggles (Agreed / Pending) so a long list never hides the other one. The
 * choice is kept in `?view=`. Once marked Supplied (delivered), each supply becomes a lot In stock.
 */
export function IncomingPanel({ incoming }: { incoming: IncomingSupply[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const count = (status: Status) => incoming.filter((r) => r.status === status).length;
  const [status, setStatus] = useState<Status>(() => {
    const fromUrl = SECTIONS.find((s) => s.view === params.get("view"));
    if (fromUrl) return fromUrl.status;
    return count("AGREED") === 0 && count("PENDING") > 0 ? "PENDING" : "AGREED";
  });
  const section = SECTIONS.find((s) => s.status === status)!;
  const rows = incoming.filter((r) => r.status === status);
  const totals = new Map<string, number>();
  for (const r of rows) totals.set(r.unit, (totals.get(r.unit) ?? 0) + r.quantity);

  function choose(next: Status) {
    setStatus(next);
    const query = new URLSearchParams(params.toString());
    query.set("view", SECTIONS.find((s) => s.status === next)!.view);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  return (
    <SectionCard
      flush
      title={
        <SelectButton
          value={status}
          options={SECTIONS}
          optionValue="status"
          optionLabel="title"
          allowEmpty={false}
          onChange={(e) => choose(e.value as Status)}
          itemTemplate={(s: Section) => {
            const n = count(s.status);
            return (
              <span className="flex align-items-center gap-2">
                <i className={s.icon} />
                {s.title}
                <Tag value={String(n)} severity={n ? s.severity : "secondary"} rounded />
              </span>
            );
          }}
          aria-label="Show agreed or pending supplies"
        />
      }
      actions={
        <Link href="/dashboard/supply-demand">
          <Button type="button" label="Supply & demand" icon="pi pi-arrow-right" iconPos="right" text size="small" />
        </Link>
      }
    >
      <div className="px-4 pt-3 flex align-items-center justify-content-between gap-3 flex-wrap">
        <p className="m-0 text-color-secondary">{section.hint}</p>
        {totals.size > 0 && (
          <span className="font-medium">
            {[...totals].map(([unit, qty]) => `${formatQty(qty)} ${unit}`).join(" + ")} in total
          </span>
        )}
      </div>
      <DataTable value={rows} dataKey="id" className="app-table mt-2" emptyMessage={section.empty}>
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
}
