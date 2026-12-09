"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import { type AccountInvite, type CreatedAccountInvite, ROLE_LABELS } from "@/lib/types";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";
import { InviteLinkDialog, InviteUserDialog } from "./invite-user-dialog";

const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const inviteeName = (i: AccountInvite) => [i.firstName, i.lastName].filter(Boolean).join(" ");

/** The "Invite user" button for the page header. */
export function InviteUserButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" label="Invite user" icon="pi pi-user-plus" onClick={() => setOpen(true)} />
      {open && <InviteUserDialog onClose={() => setOpen(false)} onCreated={() => router.refresh()} />}
    </>
  );
}

/** Pending invites with New link (renew: the old link stops working) and Revoke. */
export function InvitesTable({ invites }: { invites: AccountInvite[] }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [renewed, setRenewed] = useState<CreatedAccountInvite | null>(null);
  const [revoking, setRevoking] = useState<AccountInvite | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const paging = usePagination(invites.length);

  async function renew(i: AccountInvite) {
    setBusyId(i.id);
    const result = await apiRequest<CreatedAccountInvite>("POST", `/api/admin/invites/${i.id}/renew`);
    setBusyId(null);
    if (result.ok) {
      setRenewed(result.data);
      router.refresh();
    } else {
      toast.current?.show({ severity: "error", summary: "Couldn't make a new link", detail: result.errors.join(" "), life: 6000 });
    }
  }

  return (
    <>
      <Toast ref={toast} />
      <DataTable
        value={invites}
        {...paging}
        dataKey="id"
        size="small"
        className="app-table"
        emptyMessage="No pending invites. Use “Invite user” to add someone."
      >
        <Column
          header="Invitee"
          field="email"
          sortable
          body={(i: AccountInvite) => (
            <span className="flex flex-column gap-1">
              <span>{i.email}</span>
              {inviteeName(i) && <small className="text-color-secondary">{inviteeName(i)}</small>}
            </span>
          )}
        />
        <Column header="Role" field="role" sortable body={(i: AccountInvite) => <Tag value={ROLE_LABELS[i.role]} severity="secondary" />} />
        <Column header="Invited by" body={(i: AccountInvite) => i.invitedBy ?? <span className="text-color-secondary">—</span>} />
        <Column header="Expires" field="expiresAt" sortable body={(i: AccountInvite) => formatDateTime(i.expiresAt)} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(i: AccountInvite) => (
            <div className="flex justify-content-end gap-2">
              <Button
                type="button"
                icon="pi pi-link"
                rounded
                text
                aria-label={`New link for ${i.email}`}
                tooltip="New link (the old one stops working)"
                tooltipOptions={{ position: "top" }}
                loading={busyId === i.id}
                onClick={() => renew(i)}
              />
              <Button
                type="button"
                icon="pi pi-times"
                rounded
                text
                severity="danger"
                aria-label={`Revoke invite for ${i.email}`}
                tooltip="Revoke"
                tooltipOptions={{ position: "top" }}
                onClick={() => setRevoking(i)}
              />
            </div>
          )}
        />
      </DataTable>

      {renewed && <InviteLinkDialog created={renewed} onClose={() => setRenewed(null)} />}
      {revoking && (
        <ConfirmDeleteDialog
          header="Revoke invite?"
          confirmLabel="Revoke invite"
          endpoint={`/api/admin/invites/${revoking.id}`}
          summary={[
            { label: "Email", value: revoking.email },
            { label: "Role", value: ROLE_LABELS[revoking.role] },
          ]}
          note="The link stops working. You can invite them again later."
          onClose={() => setRevoking(null)}
          onDeleted={() => {
            setRevoking(null);
            toast.current?.show({ severity: "success", summary: "Done", detail: `Revoked the invite for ${revoking.email}.`, life: 4000 });
            router.refresh();
          }}
        >
          The invite for <strong>{revoking.email}</strong> will be revoked.
        </ConfirmDeleteDialog>
      )}
    </>
  );
}
