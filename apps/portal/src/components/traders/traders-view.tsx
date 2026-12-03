"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import { exportTraders, importSummary, TRADER_TEMPLATE } from "@/lib/trade-transfer";
import type { Trader, TraderInvite, TraderTab } from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { CsvImportDialog } from "../csv-import-dialog";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { TransferButtons } from "../transfer-buttons";
import { InviteLinkDialog } from "./invite-link-dialog";
import { TraderDialog } from "./trader-dialog";

const TABS: { tab: TraderTab; label: string; icon: string; empty: string }[] = [
  { tab: "BUYER", label: "Buyers", icon: "pi pi-shopping-cart", empty: "No buyers yet. Buyers you deal with on AgriSync show here." },
  { tab: "SELLER", label: "Sellers", icon: "pi pi-shop", empty: "No sellers yet. Sellers you deal with on AgriSync show here." },
  { tab: "SUPPLIER", label: "Suppliers", icon: "pi pi-truck", empty: "No suppliers yet. Growers you deal with on AgriSync show here." },
  {
    tab: "NOT_ON_AGRISYNC",
    label: "Not on AgriSync",
    icon: "pi pi-user-plus",
    empty: "Nobody here. Traders you add, or upload deals with, who aren't on AgriSync yet show here, ready to invite.",
  },
];

type Modal =
  | { kind: "edit"; trader?: Trader }
  | { kind: "delete"; trader: Trader }
  | { kind: "invite"; invite: TraderInvite }
  | { kind: "import" }
  | { kind: "export" }
  | null;

/**
 * Everyone the user trades with, by tab: AgriSync buyers, sellers and suppliers, and traders not on AgriSync yet
 * (placeholders, known by email) to invite. Add, edit, remove, invite, upload and download.
 */
export function TradersView({ traders, inviterName, intro }: { traders: Trader[]; inviterName: string; intro: string }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [tabIndex, setTabIndex] = useState(() => {
    const first = TABS.findIndex((t) => traders.some((r) => r.tab === t.tab));
    return first < 0 ? 0 : first;
  });
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [inviting, setInviting] = useState<string | null>(null);
  const tab = TABS[tabIndex];

  const inTab = useMemo(() => traders.filter((t) => t.tab === tab.tab), [traders, tab.tab]);
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return inTab;
    return inTab.filter((t) => [t.name, t.phone, t.email, t.location, t.products].some((v) => v?.toLowerCase().includes(q)));
  }, [inTab, search]);
  const paging = usePagination(visible.length, `${tab.tab}|${search.trim()}`);
  const notOnAgriSync = tab.tab === "NOT_ON_AGRISYNC";

  const done = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Saved", detail, life: 4000 });
    router.refresh();
  };

  async function invite(t: Trader) {
    if (!t.contactId) return;
    setInviting(t.id);
    const result = await apiRequest<TraderInvite>("POST", `/api/traders/${t.contactId}/invite`);
    setInviting(null);
    if (!result.ok) {
      toast.current?.show({ severity: "error", summary: "Couldn't create the invite", detail: result.errors.join(" "), life: 6000 });
      return;
    }
    setModal({ kind: "invite", invite: result.data });
    router.refresh();
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title="Traders"
        actions={
          <>
            <TransferButtons onDownload={() => setModal({ kind: "export" })} onUpload={() => setModal({ kind: "import" })} />
            <Button type="button" label="Add trader" icon="pi pi-plus" onClick={() => setModal({ kind: "edit" })} />
          </>
        }
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">{intro}</p>
        <TabView activeIndex={tabIndex} onTabChange={(e) => setTabIndex(e.index)} className="app-tabs">
          {TABS.map((t) => (
            <TabPanel
              key={t.tab}
              header={
                <span className="flex align-items-center gap-2">
                  <i className={t.icon} aria-hidden />
                  {t.label}
                  <Tag value={String(traders.filter((r) => r.tab === t.tab).length)} severity={t.tab === "NOT_ON_AGRISYNC" ? "warning" : "secondary"} rounded />
                </span>
              }
            />
          ))}
        </TabView>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, email, phone, location or products" aria-label="Search" className="w-full" />
          </IconField>
        </div>
        <DataTable
          value={visible}
          dataKey="id"
          size="small"
          className="app-table"
          emptyMessage={inTab.length ? "No traders match your search." : tab.empty}
          {...paging}
        >
          <Column
            header="Trader"
            body={(t: Trader) => (
              <span className="flex flex-column gap-1 align-items-start">
                <span className="font-medium">{t.name}</span>
                {t.invited ? (
                  <Tag value="Invited" icon="pi pi-send" severity="info" className="white-space-nowrap" />
                ) : !t.contactId ? (
                  <small className="text-color-secondary">Not saved</small>
                ) : t.memberSince ? (
                  <small className="text-color-secondary white-space-nowrap">On AgriSync since {new Date(t.memberSince).toLocaleDateString()}</small>
                ) : null}
              </span>
            )}
          />
          <Column
            header="Contact"
            body={(t: Trader) =>
              !t.phone && !t.email ? (
                <span className="app-error-text text-sm">Add their email</span>
              ) : (
                <span className="flex flex-column gap-1">
                  {t.phone && (
                    <a href={`tel:${t.phone}`} className="no-underline white-space-nowrap">
                      <i className="pi pi-phone text-xs mr-1" />
                      {t.phone}
                    </a>
                  )}
                  {t.email ? (
                    <a href={`mailto:${t.email}`} className="no-underline text-sm" style={{ wordBreak: "break-all" }}>
                      <i className="pi pi-envelope text-xs mr-1" />
                      {t.email}
                    </a>
                  ) : (
                    <span className="app-error-text text-sm">Add their email</span>
                  )}
                </span>
              )
            }
          />
          <Column header="Location" body={(t: Trader) => t.location ?? <span className="text-color-secondary">—</span>} />
          <Column
            header="Products"
            body={(t: Trader) => (
              <span className="flex flex-column gap-1">
                {t.products ?? <span className="text-color-secondary">—</span>}
                {t.notes && <small className="text-color-secondary line-height-3">{t.notes}</small>}
              </span>
            )}
          />
          <Column
            header="Deals"
            body={(t: Trader) => (
              <span className="flex flex-column gap-1">
                <span>{t.deals + t.supplyCount}</span>
                {(t.lastDealDate || t.lastSupplyDate) && (
                  <small className="text-color-secondary white-space-nowrap">
                    Last {formatDue([t.lastDealDate, t.lastSupplyDate].filter(Boolean).sort().at(-1)!, true)}
                  </small>
                )}
              </span>
            )}
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(t: Trader) => (
              <span className="flex justify-content-end gap-1">
                {notOnAgriSync && t.contactId && t.email && (
                  <Button
                    type="button"
                    label={t.invited ? "Invite link" : "Invite"}
                    icon={t.invited ? "pi pi-link" : "pi pi-send"}
                    size="small"
                    text
                    loading={inviting === t.id}
                    onClick={() => invite(t)}
                  />
                )}
                {t.contactId ? (
                  <>
                    <Button type="button" icon="pi pi-pencil" size="small" text aria-label={`Edit ${t.name}`} onClick={() => setModal({ kind: "edit", trader: t })} />
                    <Button type="button" icon="pi pi-trash" size="small" text severity="danger" aria-label={`Remove ${t.name}`} onClick={() => setModal({ kind: "delete", trader: t })} />
                  </>
                ) : (
                  <Button type="button" label="Save" icon="pi pi-user-plus" size="small" text onClick={() => setModal({ kind: "edit", trader: t })} />
                )}
              </span>
            )}
          />
        </DataTable>
      </SectionCard>

      {modal?.kind === "edit" && (
        <TraderDialog
          trader={modal.trader}
          onClose={() => setModal(null)}
          onSaved={(t, inv) => {
            if (inv) {
              setModal({ kind: "invite", invite: inv });
              router.refresh();
            } else {
              setModal(null);
              done(`${modal.trader?.contactId ? "Saved" : "Added"} ${t.name}${t.tab === "NOT_ON_AGRISYNC" ? " (not on AgriSync yet)" : ""}.`);
            }
          }}
        />
      )}
      {modal?.kind === "invite" && <InviteLinkDialog invite={modal.invite} inviterName={inviterName} onClose={() => setModal(null)} />}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header="Remove this trader?"
          confirmLabel="Yes, remove"
          endpoint={`/api/traders/${modal.trader.contactId}`}
          summary={[
            { label: "Trader", value: modal.trader.name },
            { label: "Deals", value: modal.trader.deals + modal.trader.supplyCount },
          ]}
          note={
            modal.trader.tab !== "NOT_ON_AGRISYNC"
              ? "Their AgriSync account isn't affected, and your deals with them stay. They stay in this list while you have deals together."
              : modal.trader.invited
                ? "Their invite link stops working. Deals you recorded with them keep their name."
                : "Deals you recorded with them keep their name."
          }
          onClose={() => setModal(null)}
          onDeleted={() => {
            const name = modal.trader.name;
            setModal(null);
            done(`Removed ${name}.`);
          }}
        >
          {modal.trader.name} will be removed from your saved traders.
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "export" && (
        <ExportDialog
          title={`Download ${tab.label.toLowerCase()}`}
          rowCount={visible.length}
          noun="traders"
          onExport={(format) => exportTraders(format, visible, [tab.label, ...(search.trim() ? [`Search: ${search.trim()}`] : [])])}
          onClose={() => setModal(null)}
        >
          <small className="text-color-secondary line-height-3">
            The {tab.label} tab{search.trim() ? ", matching your search" : ""}. The CSV can be uploaded again (traders already in your list are skipped).
          </small>
        </ExportDialog>
      )}
      {modal?.kind === "import" && (
        <CsvImportDialog
          title="Upload traders"
          templateName="traders-template.csv"
          templateRows={TRADER_TEMPLATE}
          previewEndpoint="/api/traders/import/preview"
          importEndpoint="/api/traders/import"
          noun="traders"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>name</strong> and <strong>email</strong> (required). The email links them to their AgriSync account, or adds
                them under Not on AgriSync, ready to invite.
              </li>
              <li>
                <strong>phone</strong>, <strong>location</strong>, <strong>products</strong>, <strong>notes</strong> (optional): your own
                notes about them.
              </li>
              <li>Emails already in your list, or repeated in the file, are rejected.</li>
              <li>Up to 1,000 rows and 1 MB per file.</li>
            </ul>
          }
          onClose={() => setModal(null)}
          onImported={(r) => {
            setModal(null);
            done(importSummary(r, "trader"));
          }}
        />
      )}
    </>
  );
}

