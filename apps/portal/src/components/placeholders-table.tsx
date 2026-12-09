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
import { usePagination } from "@/lib/pagination";
import { type AdminPlaceholder, ROLE_LABELS } from "@/lib/types";
import { BulkActionDialog, SelectionBar } from "./bulk-action-dialog";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { InviteUserDialog } from "./invite-user-dialog";
import { PlaceholderDialog } from "./placeholder-dialog";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

/**
 * Traders users added who aren't on AgriSync yet, with Invite, Edit and Delete each. Accepting the invite creates
 * their account, and every trader pointing at the placeholder links to it.
 */
export function PlaceholdersTable({ placeholders }: { placeholders: AdminPlaceholder[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [inviting, setInviting] = useState<AdminPlaceholder | null>(null);
  const [editing, setEditing] = useState<AdminPlaceholder | null>(null);
  const [deleting, setDeleting] = useState<AdminPlaceholder | null>(null);
  const [selected, setSelected] = useState<AdminPlaceholder[]>([]);
  const [bulkDelete, setBulkDelete] = useState(false);
  const toast = useRef<Toast>(null);

  function done(message: string) {
    setEditing(null);
    setDeleting(null);
    setBulkDelete(false);
    setSelected([]);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? placeholders.filter((p) => [p.name, p.email, p.phone ?? "", p.location ?? "", p.addedBy?.name ?? ""].some((s) => s.toLowerCase().includes(q)))
      : placeholders;
  }, [placeholders, search]);
  const paging = usePagination(visible.length, search.trim());

  const [first, ...rest] = (inviting?.name ?? "").trim().split(/\s+/);

  return (
    <>
      <Toast ref={toast} />
      <div className="flex flex-wrap align-items-center gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search placeholders" aria-label="Search placeholders" className="w-full" />
        </IconField>
      </div>
      <SelectionBar count={selected.length} onClear={() => setSelected([])}>
        <Button type="button" label="Delete" icon="pi pi-trash" size="small" severity="danger" outlined onClick={() => setBulkDelete(true)} />
      </SelectionBar>
      <DataTable
        value={visible}
        {...paging}
        dataKey="id"
        size="small"
        className="app-table"
        selectionMode="checkbox"
        selection={selected}
        onSelectionChange={(e) => setSelected(e.value as AdminPlaceholder[])}
        emptyMessage={placeholders.length ? "No placeholders match your search." : "No placeholders. Everyone users added as a trader is on AgriSync."}
      >
        <Column selectionMode="multiple" headerStyle={{ width: "3rem" }} />
        <Column
          header="Placeholder"
          field="name"
          sortable
          body={(p: AdminPlaceholder) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{p.name}</span>
              <small className="text-color-secondary">{[p.email, p.phone].filter(Boolean).join(" · ")}</small>
              {p.location && (
                <small className="text-color-secondary">
                  <i className="pi pi-map-marker text-xs mr-1" />
                  {p.location}
                </small>
              )}
            </span>
          )}
        />
        <Column
          header="In traders of"
          field="traderCount"
          sortable
          body={(p: AdminPlaceholder) => `${p.traderCount} user${p.traderCount === 1 ? "" : "s"}`}
        />
        <Column
          header="Added by"
          body={(p: AdminPlaceholder) =>
            p.addedBy ? (
              <span className="flex flex-column">
                <span>{p.addedBy.name}</span>
                <small className="text-color-secondary">{formatDate(p.createdAt)}</small>
              </span>
            ) : (
              <span className="text-color-secondary">Deleted account · {formatDate(p.createdAt)}</span>
            )
          }
        />
        <Column
          header="Invite"
          body={(p: AdminPlaceholder) =>
            p.invite ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value={`Invited as ${ROLE_LABELS[p.invite.role]}`} severity="info" icon="pi pi-envelope" />
                <small className="text-color-secondary">Until {formatDate(p.invite.expiresAt)}</small>
              </span>
            ) : (
              <Tag value="Not invited" severity="secondary" />
            )
          }
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(p: AdminPlaceholder) => (
            <div className="flex justify-content-end align-items-center gap-1">
              <Button
                type="button"
                label={p.invite ? "Invite again" : "Invite"}
                icon="pi pi-user-plus"
                size="small"
                outlined={!!p.invite}
                onClick={() => setInviting(p)}
              />
              <Button
                type="button"
                icon="pi pi-pencil"
                rounded
                text
                aria-label={`Edit ${p.name}`}
                tooltip="Edit"
                tooltipOptions={{ position: "top" }}
                onClick={() => setEditing(p)}
              />
              <Button
                type="button"
                icon="pi pi-trash"
                rounded
                text
                severity="danger"
                aria-label={`Delete ${p.name}`}
                tooltip="Delete"
                tooltipOptions={{ position: "top" }}
                onClick={() => setDeleting(p)}
              />
            </div>
          )}
        />
      </DataTable>
      {editing && <PlaceholderDialog placeholder={editing} onClose={() => setEditing(null)} onSaved={(p) => done(`Saved changes to ${p.name}.`)} />}
      {bulkDelete && (
        <BulkActionDialog
          header={`Delete ${selected.length} placeholder${selected.length === 1 ? "" : "s"}?`}
          endpoint="/api/admin/placeholders/bulk/delete"
          items={selected.map((p) => ({ id: p.id, label: `${p.name} (${p.email})` }))}
          confirmLabel="Delete"
          icon="pi pi-trash"
          severity="danger"
          onClose={() => setBulkDelete(false)}
          onDone={(n) => done(`Deleted ${n} placeholder${n === 1 ? "" : "s"}.`)}
        >
          Users who have them as a trader keep that trader and its deals as their own private record. It won&apos;t be shared any
          more, or linked when someone joins with that email. Pending invites stay valid. This can&apos;t be undone.
        </BulkActionDialog>
      )}
      {deleting && (
        <ConfirmDeleteDialog
          header="Delete this placeholder?"
          endpoint={`/api/admin/placeholders/${deleting.id}`}
          summary={[
            { label: "Placeholder", value: deleting.name },
            { label: "Email", value: deleting.email },
            { label: "In traders of", value: `${deleting.traderCount} user${deleting.traderCount === 1 ? "" : "s"}` },
          ]}
          note={
            deleting.invite
              ? "A pending invite for this email stays valid; revoke it under Pending invites if you don't want them to join. This can't be undone."
              : "This can't be undone."
          }
          onClose={() => setDeleting(null)}
          onDeleted={() => done(`Deleted ${deleting.name}.`)}
        >
          {deleting.traderCount
            ? `The ${deleting.traderCount} user${deleting.traderCount === 1 ? "" : "s"} who have ${deleting.name} as a trader keep that trader and its deals as their own private record. It won't be shared any more, or linked if someone joins with ${deleting.email}.`
            : `Nobody has ${deleting.name} as a trader any more, so nothing else changes.`}
        </ConfirmDeleteDialog>
      )}
      {inviting && (
        <InviteUserDialog
          prefill={{
            email: inviting.email,
            firstName: first || undefined,
            lastName: rest.join(" ") || undefined,
            role: inviting.invite?.role,
            note: `${inviting.name} is in ${inviting.traderCount} user${inviting.traderCount === 1 ? "'s" : "s'"} traders. When they accept, those traders link to their new account.${
              inviting.invite ? " This replaces the pending invite: its link stops working." : ""
            }`,
          }}
          onClose={() => setInviting(null)}
          onCreated={() => router.refresh()}
        />
      )}
    </>
  );
}
