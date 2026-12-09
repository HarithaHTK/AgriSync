"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import { usePagination } from "@/lib/pagination";
import { formatLkr, type ImportResult, type Trader, type TraderDeals, type TraderRelation } from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { CsvImportDialog } from "../csv-import-dialog";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { AddTraderDialog } from "./add-trader-dialog";
import { TraderDialog } from "./trader-dialog";

const RELATION_LABELS: Record<TraderRelation, string> = { SUPPLIER: "Bought from", BUYER: "Sold to", BOTH: "Both", NONE: "No deals yet" };
const RELATION_SEVERITY: Record<TraderRelation, "info" | "success" | "warning" | "secondary"> = {
  SUPPLIER: "info",
  BUYER: "success",
  BOTH: "warning",
  NONE: "secondary",
};
const ROLE_LABELS = { BUYER: "buyer", SELLER: "seller", SUPPLIER: "supplier", ADMIN: "admin" } as const;

type Filter = "ALL" | "BOUGHT" | "SOLD" | "NONE";
const FILTERS: { label: string; value: Filter }[] = [
  { label: "All traders", value: "ALL" },
  { label: "Bought from", value: "BOUGHT" },
  { label: "Sold to", value: "SOLD" },
  { label: "No deals yet", value: "NONE" },
];
const matches = (t: Trader, f: Filter) =>
  f === "ALL" ||
  (f === "BOUGHT" && (t.relation === "SUPPLIER" || t.relation === "BOTH")) ||
  (f === "SOLD" && (t.relation === "BUYER" || t.relation === "BOTH")) ||
  (f === "NONE" && t.relation === "NONE");

const TEMPLATE = [
  ["name", "phone", "email", "location", "notes"],
  ["Green Farm", "0771234567", "greenfarm@example.com", "Dambulla", "Tomatoes and beans"],
  ["City Grocers", "0112345678", "orders@citygrocers.example.com", "Colombo 05", "Buys weekly"],
];

type Modal = { kind: "add" } | { kind: "trader"; trader: Trader } | { kind: "delete"; trader: Trader } | { kind: "import" } | { kind: "export" } | null;

/** "3 deals · Rs. 42,000.00" (with * when some deals have no price). */
function DealsCell({ d }: { d: TraderDeals }) {
  if (!d.deals) return <span className="text-color-secondary">—</span>;
  return (
    <span className="flex flex-column">
      <strong className="white-space-nowrap">
        {formatLkr(d.amount)}
        {d.amountIncomplete && <span title="Some deals have no price yet">*</span>}
      </strong>
      <small className="text-color-secondary">
        {d.deals} deal{d.deals === 1 ? "" : "s"}
      </small>
    </span>
  );
}

/**
 * Your traders: everyone you buy stock from or sell stock to, with deals and amounts each way. AgriSync
 * users they dealt with are added automatically; find others, add new ones as placeholders, or import a CSV.
 */
export function TradersView({ traders }: { traders: Trader[] }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("ALL");

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return traders.filter(
      (t) => matches(t, filter) && (!q || [t.name, t.phone ?? "", t.email ?? "", t.location ?? "", t.notes ?? ""].some((s) => s.toLowerCase().includes(q))),
    );
  }, [traders, search, filter]);
  const paging = usePagination(visible.length, `${search.trim()}|${filter}`);
  const totals = visible.reduce((s, t) => ({ bought: s.bought + t.bought.amount, sold: s.sold + t.sold.amount }), { bought: 0, sold: 0 });

  function done(message: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  /** The first five columns match the import template, so a CSV download can be re-uploaded. */
  function exportTraders(format: ExportFormat) {
    const filters = [search.trim() && `Search: "${search.trim()}"`, filter !== "ALL" && FILTERS.find((f) => f.value === filter)?.label].filter(Boolean);
    return exportData(format, {
      filename: `agrisync-traders-${fileDate()}`,
      title: "Traders",
      subtitle: [`${visible.length} traders${filters.length ? ` · ${filters.join(" · ")}` : ""}`, generatedAt()],
      sheetName: "Traders",
      rows: visible,
      columns: [
        { header: "Name", csvHeader: "name", value: (t) => t.name, width: 28 },
        { header: "Phone", csvHeader: "phone", value: (t) => t.phone ?? "", width: 14 },
        { header: "Email", csvHeader: "email", value: (t) => t.email ?? "", width: 28 },
        { header: "Location", csvHeader: "location", value: (t) => t.location ?? "", width: 18 },
        { header: "Notes", csvHeader: "notes", value: (t) => t.notes ?? "", width: 30 },
        { header: "AgriSync", csvHeader: "agrisync", value: (t) => (t.role ? ROLE_LABELS[t.role] : ""), width: 10 },
        { header: "Relation", csvHeader: "relation", value: (t) => RELATION_LABELS[t.relation], width: 12 },
        { header: "Bought deals", csvHeader: "bought_deals", value: (t) => t.bought.deals, type: "number", width: 10 },
        { header: "Bought (LKR)", csvHeader: "bought_lkr", value: (t) => t.bought.amount, type: "money", width: 14 },
        { header: "Sold deals", csvHeader: "sold_deals", value: (t) => t.sold.deals, type: "number", width: 10 },
        { header: "Sold (LKR)", csvHeader: "sold_lkr", value: (t) => t.sold.amount, type: "money", width: 14 },
        { header: "Last deal", csvHeader: "last_deal", value: (t) => t.lastDealOn ?? "", width: 12 },
      ],
      totals: ["bought_deals", "bought_lkr", "sold_deals", "sold_lkr"],
    });
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Your traders"
        actions={
          <>
            <Button type="button" label="Download" icon="pi pi-download" outlined onClick={() => setModal({ kind: "export" })} />
            <Button type="button" label="Import CSV" icon="pi pi-upload" outlined onClick={() => setModal({ kind: "import" })} />
            <Button type="button" label="Add trader" icon="pi pi-plus" onClick={() => setModal({ kind: "add" })} />
          </>
        }
        flush
      >
        <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
          Everyone you buy stock from or sell stock to. People you trade with on AgriSync are added automatically. Find others on
          AgriSync, add someone who isn&apos;t on AgriSync yet by email, or import them from a CSV.
        </p>
        <div className="flex flex-wrap align-items-center gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search traders" aria-label="Search traders" className="w-full" />
          </IconField>
          <Dropdown value={filter} options={FILTERS} onChange={(e) => setFilter(e.value)} aria-label="Filter by deals" style={{ minWidth: "12rem" }} />
          {visible.length > 0 && (
            <span className="text-color-secondary text-sm">
              Bought {formatLkr(totals.bought)} · Sold {formatLkr(totals.sold)}
            </span>
          )}
        </div>
        <DataTable
          value={visible}
          {...paging}
          dataKey="id"
          className="app-table"
          emptyMessage={traders.length ? "No traders match your search." : "No traders yet. They appear here once you buy or sell stock, or add one."}
        >
          <Column
            header="Trader"
            body={(t: Trader) => (
              <span className="flex flex-column gap-1">
                <span className="flex align-items-center gap-2 flex-wrap">
                  <span className="font-medium">{t.name}</span>
                  {t.role && <Tag value={`AgriSync ${ROLE_LABELS[t.role]}`} icon="pi pi-verified" severity="success" rounded className="text-xs" />}
                  {t.placeholderId && (
                    <Tag
                      value="Not on AgriSync"
                      icon="pi pi-user"
                      severity="secondary"
                      rounded
                      className="text-xs"
                      title="A placeholder: they're linked to their account when they join AgriSync with this email."
                    />
                  )}
                </span>
                {(t.phone || t.email) && (
                  <small className="text-color-secondary">{[t.phone, t.email].filter(Boolean).join(" · ")}</small>
                )}
                {t.location && (
                  <small className="text-color-secondary">
                    <i className="pi pi-map-marker text-xs mr-1" />
                    {t.location}
                  </small>
                )}
              </span>
            )}
          />
          <Column header="Relation" body={(t: Trader) => <Tag value={RELATION_LABELS[t.relation]} severity={RELATION_SEVERITY[t.relation]} />} />
          <Column header="Bought from them" body={(t: Trader) => <DealsCell d={t.bought} />} />
          <Column header="Sold to them" body={(t: Trader) => <DealsCell d={t.sold} />} />
          <Column header="Last deal" body={(t: Trader) => (t.lastDealOn ? <span className="white-space-nowrap">{formatDue(t.lastDealOn, true)}</span> : "—")} />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(t: Trader) => (
              <div className="flex justify-content-end gap-2">
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  rounded
                  text
                  aria-label={`Edit ${t.name}`}
                  tooltip="Edit"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => setModal({ kind: "trader", trader: t })}
                />
                <Button
                  type="button"
                  icon="pi pi-trash"
                  rounded
                  text
                  severity="danger"
                  aria-label={`Remove ${t.name}`}
                  tooltip={t.relation === "NONE" ? "Remove" : "Traders you've dealt with stay in the list"}
                  tooltipOptions={{ position: "top", showOnDisabled: true }}
                  disabled={t.relation !== "NONE"}
                  onClick={() => setModal({ kind: "delete", trader: t })}
                />
              </div>
            )}
          />
        </DataTable>
      </SectionCard>

      {modal?.kind === "export" && (
        <ExportDialog title="Download traders" rowCount={visible.length} noun="traders" onExport={exportTraders} onClose={() => setModal(null)}>
          {(search || filter !== "ALL") && <small className="text-color-secondary">Only the traders matching your current search and filter are included.</small>}
        </ExportDialog>
      )}
      {modal?.kind === "import" && (
        <CsvImportDialog
          title="Import traders from CSV"
          templateName="traders-template.csv"
          templateRows={TEMPLATE}
          previewEndpoint="/api/traders/import/preview"
          importEndpoint="/api/traders/import"
          noun="traders"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>name</strong> (required). Names you already have, or repeat in the file, are rejected.
              </li>
              <li>
                <strong>phone</strong>, <strong>location</strong> (optional).
              </li>
              <li>
                <strong>email</strong> (required). If it belongs to someone on AgriSync, or to a trader someone else added, the
                trader is linked to them; otherwise they&apos;re added as a placeholder until they join.
              </li>
              <li>
                <strong>notes</strong> (optional, up to 500 characters).
              </li>
              <li>Up to 1,000 rows and 1 MB per file.</li>
            </ul>
          }
          onClose={() => setModal(null)}
          onImported={(r: ImportResult) =>
            done(`Imported ${r.imported} trader${r.imported === 1 ? "" : "s"}${r.skipped ? `, skipped ${r.skipped} rejected row${r.skipped === 1 ? "" : "s"}` : ""}.`)
          }
        />
      )}
      {modal?.kind === "add" && <AddTraderDialog onClose={() => setModal(null)} onSaved={(t) => done(`Added ${t.name}.`)} />}
      {modal?.kind === "trader" && (
        <TraderDialog trader={modal.trader} onClose={() => setModal(null)} onSaved={(t) => done(`Saved changes to ${t.name}.`)} />
      )}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header="Remove this trader?"
          confirmLabel="Yes, remove"
          endpoint={`/api/traders/${modal.trader.id}`}
          summary={[
            { label: "Trader", value: modal.trader.name },
            ...(modal.trader.phone ? [{ label: "Phone", value: modal.trader.phone }] : []),
          ]}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Removed ${modal.trader.name}.`)}
        >
          {modal.trader.name} will be removed from your traders.
        </ConfirmDeleteDialog>
      )}
    </>
  );
}
