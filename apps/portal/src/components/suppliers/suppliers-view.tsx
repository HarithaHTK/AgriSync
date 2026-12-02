"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import type { Supplier, SupplierInvite } from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { SectionCard } from "../section-card";
import { formatDue } from "../supply-demand/demand-utils";
import { InviteLinkDialog } from "./invite-link-dialog";
import { SupplierDialog } from "./supplier-dialog";

type Modal = { kind: "edit"; supplier?: Supplier } | { kind: "delete"; supplier: Supplier } | { kind: "invite"; invite: SupplierInvite } | null;

/** The buyer's suppliers: add, edit, remove, and invite them to AgriSync as sellers. */
export function SuppliersView({ suppliers, buyerName }: { suppliers: Supplier[]; buyerName: string }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [inviting, setInviting] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) =>
      [s.name, s.phone, s.email, s.location, s.products].some((v) => v?.toLowerCase().includes(q)),
    );
  }, [suppliers, search]);
  const paging = usePagination(visible.length, search.trim());
  const onAgriSync = suppliers.filter((s) => s.seller).length;

  const done = (detail: string) => {
    toast.current?.show({ severity: "success", summary: "Saved", detail, life: 4000 });
    router.refresh();
  };

  async function invite(s: Supplier) {
    setInviting(s.id);
    const result = await apiRequest<SupplierInvite>("POST", `/api/suppliers/${s.id}/invite`);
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
        title={
          <span>
            Suppliers {onAgriSync > 0 && <Tag value={`${onAgriSync} on AgriSync`} severity="success" rounded className="ml-2" />}
          </span>
        }
        actions={<Button type="button" label="Add supplier" icon="pi pi-plus" size="small" onClick={() => setModal({ kind: "edit" })} />}
        flush
      >
        <p className="text-color-secondary m-0 px-4 pt-3 line-height-3">
          Keep the people you buy from in one place. They&apos;re offered when you add a supply to a demand. Invite them to AgriSync so
          they can see your demands in the market and send you supply requests.
        </p>
        <div className="flex flex-wrap gap-2 px-4 py-3">
          <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
            <InputIcon className="pi pi-search" />
            <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, location or products" aria-label="Search" className="w-full" />
          </IconField>
        </div>
        <DataTable
          value={visible}
          dataKey="id"
          size="small"
          className="app-table"
          emptyMessage={suppliers.length ? "No suppliers match your search." : "No suppliers yet. Add the people you buy from."}
          {...paging}
        >
          <Column
            header="Supplier"
            body={(s: Supplier) => (
              <span className="flex flex-column gap-1 align-items-start">
                <span className="font-medium">{s.name}</span>
                {s.seller ? (
                  <Tag value="On AgriSync" icon="pi pi-verified" severity="success" className="white-space-nowrap" />
                ) : s.invited ? (
                  <Tag value="Invited" icon="pi pi-send" severity="info" className="white-space-nowrap" />
                ) : null}
              </span>
            )}
          />
          <Column
            header="Contact"
            body={(s: Supplier) =>
              !s.phone && !s.email ? (
                <span className="text-color-secondary">—</span>
              ) : (
                <span className="flex flex-column gap-1">
                  {s.phone && (
                    <a href={`tel:${s.phone}`} className="no-underline white-space-nowrap">
                      <i className="pi pi-phone text-xs mr-1" />
                      {s.phone}
                    </a>
                  )}
                  {s.email && (
                    <a href={`mailto:${s.email}`} className="no-underline text-sm" style={{ wordBreak: "break-all" }}>
                      <i className="pi pi-envelope text-xs mr-1" />
                      {s.email}
                    </a>
                  )}
                </span>
              )
            }
          />
          <Column header="Location" body={(s: Supplier) => s.location ?? <span className="text-color-secondary">—</span>} />
          <Column
            header="Products"
            body={(s: Supplier) => (
              <span className="flex flex-column gap-1">
                {s.products ?? <span className="text-color-secondary">—</span>}
                {s.notes && <small className="text-color-secondary line-height-3">{s.notes}</small>}
              </span>
            )}
          />
          <Column
            header="Supplies"
            body={(s: Supplier) => (
              <span className="flex flex-column gap-1">
                <span>{s.supplyCount}</span>
                {s.lastSupplyDate && <small className="text-color-secondary white-space-nowrap">Last {formatDue(s.lastSupplyDate, true)}</small>}
              </span>
            )}
          />
          <Column
            header={<span className="p-hidden-accessible">Actions</span>}
            align="right"
            body={(s: Supplier) => (
              <span className="flex justify-content-end gap-1">
                {!s.seller && (
                  <Button
                    type="button"
                    label={s.invited ? "Invite link" : "Invite"}
                    icon={s.invited ? "pi pi-link" : "pi pi-send"}
                    size="small"
                    text
                    loading={inviting === s.id}
                    onClick={() => invite(s)}
                  />
                )}
                <Button type="button" icon="pi pi-pencil" size="small" text aria-label={`Edit ${s.name}`} onClick={() => setModal({ kind: "edit", supplier: s })} />
                <Button type="button" icon="pi pi-trash" size="small" text severity="danger" aria-label={`Remove ${s.name}`} onClick={() => setModal({ kind: "delete", supplier: s })} />
              </span>
            )}
          />
        </DataTable>
      </SectionCard>

      {modal?.kind === "edit" && (
        <SupplierDialog
          supplier={modal.supplier}
          onClose={() => setModal(null)}
          onSaved={(s, inv) => {
            if (inv) {
              setModal({ kind: "invite", invite: inv });
              router.refresh();
            } else {
              setModal(null);
              done(`${modal.supplier ? "Saved" : "Added"} ${s.name}.`);
            }
          }}
        />
      )}
      {modal?.kind === "invite" && <InviteLinkDialog invite={modal.invite} buyerName={buyerName} onClose={() => setModal(null)} />}
      {modal?.kind === "delete" && (
        <ConfirmDeleteDialog
          header="Remove this supplier?"
          confirmLabel="Yes, remove"
          endpoint={`/api/suppliers/${modal.supplier.id}`}
          summary={[
            { label: "Supplier", value: modal.supplier.name },
            { label: "Supplies recorded", value: modal.supplier.supplyCount },
          ]}
          note={
            modal.supplier.seller
              ? "Their AgriSync account isn't affected, and past supplies keep their name."
              : modal.supplier.invited
                ? "Their invite link stops working. Past supplies keep their name."
                : "Past supplies keep their name."
          }
          onClose={() => setModal(null)}
          onDeleted={() => {
            const name = modal.supplier.name;
            setModal(null);
            done(`Removed ${name}.`);
          }}
        >
          {modal.supplier.name} will be removed from your suppliers.
        </ConfirmDeleteDialog>
      )}
    </>
  );
}
