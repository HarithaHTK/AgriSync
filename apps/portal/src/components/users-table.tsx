"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Password } from "primereact/password";
import { Tag, type TagProps } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { usePagination } from "@/lib/pagination";
import { type AdminUser, fullName, ROLE_LABELS, type Role, type User } from "@/lib/types";
import { BulkActionDialog, SelectionBar } from "./bulk-action-dialog";
import { FormErrors } from "./form-errors";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ label: ROLE_LABELS[r], value: r }));
const ROLE_SEVERITY: Record<Role, TagProps["severity"]> = { ADMIN: "danger", BUYER: "success", SELLER: "info", SUPPLIER: "warning" };

const formatDate = (iso: string) => new Date(iso).toLocaleDateString();
const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

type StatusFilter = "ALL" | "ACTIVE" | "SUSPENDED";
const ROLE_FILTER_OPTIONS = [{ label: "All roles", value: "ALL" }, ...ROLE_OPTIONS];
const STATUS_FILTER_OPTIONS: { label: string; value: StatusFilter }[] = [
  { label: "Any status", value: "ALL" },
  { label: "Active", value: "ACTIVE" },
  { label: "Suspended", value: "SUSPENDED" },
];

/**
 * Admin users table: search and filter, then Edit / Suspend or Reactivate / Delete, one at a time or for the selected
 * rows at once (the admin's own row can't be selected). Rows come from the server page;
 * after a change we router.refresh() so the page refetches from the backend (the backend enforces every rule).
 */
export function UsersTable({ users, currentUserId }: { users: AdminUser[]; currentUserId: string }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [editing, setEditing] = useState<AdminUser | null>(null);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);
  const [suspending, setSuspending] = useState<AdminUser | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selected, setSelected] = useState<AdminUser[]>([]);
  const [bulk, setBulk] = useState<"suspend" | "reactivate" | "delete" | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(
      (u) =>
        (!q || fullName(u).toLowerCase().includes(q) || u.email.includes(q)) &&
        (roleFilter === "ALL" || u.role === roleFilter) &&
        (statusFilter === "ALL" || (statusFilter === "SUSPENDED") === !!u.suspendedAt),
    );
  }, [users, search, roleFilter, statusFilter]);
  const paging = usePagination(visible.length, `${search.trim()}|${roleFilter}|${statusFilter}`);

  function done(message: string) {
    setEditing(null);
    setDeleting(null);
    setSuspending(null);
    setBulk(null);
    setSelected([]);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  async function reactivate(u: AdminUser) {
    const result = await apiRequest<AdminUser>("POST", `/api/admin/users/${u.id}/reactivate`);
    if (result.ok) done(`${fullName(u)} can sign in again.`);
    else toast.current?.show({ severity: "error", summary: "Couldn't reactivate", detail: result.errors.join(" "), life: 6000 });
  }

  return (
    <>
      <Toast ref={toast} />
      <div className="flex flex-wrap align-items-center gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email"
            aria-label="Search users"
            className="w-full"
          />
        </IconField>
        <Dropdown
          value={roleFilter}
          options={ROLE_FILTER_OPTIONS}
          onChange={(e) => setRoleFilter(e.value as Role | "ALL")}
          aria-label="Filter by role"
        />
        <Dropdown
          value={statusFilter}
          options={STATUS_FILTER_OPTIONS}
          onChange={(e) => setStatusFilter(e.value as StatusFilter)}
          aria-label="Filter by status"
        />
      </div>
      <SelectionBar count={selected.length} onClear={() => setSelected([])}>
        <Button type="button" label="Suspend" icon="pi pi-ban" size="small" severity="warning" outlined onClick={() => setBulk("suspend")} />
        {selected.some((u) => u.suspendedAt) && (
          <Button type="button" label="Reactivate" icon="pi pi-replay" size="small" severity="success" outlined onClick={() => setBulk("reactivate")} />
        )}
        <Button type="button" label="Delete" icon="pi pi-trash" size="small" severity="danger" outlined onClick={() => setBulk("delete")} />
      </SelectionBar>
      <DataTable
        value={visible}
        {...paging}
        dataKey="id"
        size="small"
        emptyMessage={users.length ? "No users match." : "No users found."}
        className="app-table"
        selectionMode="checkbox"
        selection={selected}
        onSelectionChange={(e) => setSelected(e.value as AdminUser[])}
        isDataSelectable={(e) => (e.data as AdminUser).id !== currentUserId}
      >
        <Column selectionMode="multiple" headerStyle={{ width: "3rem" }} />
        <Column
          header="Name"
          field="firstName"
          sortable
          body={(u: User) => (
            <span className="flex align-items-center gap-2">
              {fullName(u)}
              {u.id === currentUserId && <Tag value="you" severity="secondary" rounded />}
            </span>
          )}
        />
        <Column header="Email" field="email" sortable />
        <Column
          header="Role"
          field="role"
          sortable
          body={(u: User) => <Tag value={ROLE_LABELS[u.role]} severity={ROLE_SEVERITY[u.role]} />}
        />
        <Column
          header="Status"
          field="suspendedAt"
          sortable
          body={(u: AdminUser) =>
            u.suspendedAt ? (
              <Tag
                value="Suspended"
                severity="danger"
                icon="pi pi-ban"
                title={`Suspended ${formatDateTime(u.suspendedAt)}${u.suspendedReason ? `: ${u.suspendedReason}` : ""}`}
              />
            ) : (
              <Tag value="Active" severity="success" />
            )
          }
        />
        <Column
          header="Last sign-in"
          field="lastLoginAt"
          sortable
          body={(u: AdminUser) => (u.lastLoginAt ? formatDateTime(u.lastLoginAt) : <span className="text-color-secondary">Never</span>)}
        />
        <Column header="Joined" field="createdAt" sortable body={(u: User) => formatDate(u.createdAt)} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(u: AdminUser) => {
            const isSelf = u.id === currentUserId;
            return (
              <div className="flex justify-content-end gap-2">
                <Button
                  type="button"
                  icon="pi pi-pencil"
                  rounded
                  text
                  aria-label={`Edit ${fullName(u)}`}
                  tooltip="Edit"
                  tooltipOptions={{ position: "top" }}
                  onClick={() => setEditing(u)}
                />
                {u.suspendedAt ? (
                  <Button
                    type="button"
                    icon="pi pi-replay"
                    rounded
                    text
                    severity="success"
                    aria-label={`Reactivate ${fullName(u)}`}
                    tooltip="Reactivate"
                    tooltipOptions={{ position: "top" }}
                    onClick={() => reactivate(u)}
                  />
                ) : (
                  <Button
                    type="button"
                    icon="pi pi-ban"
                    rounded
                    text
                    severity="warning"
                    aria-label={`Suspend ${fullName(u)}`}
                    tooltip={isSelf ? "You can't suspend your own account" : "Suspend access"}
                    tooltipOptions={{ position: "top", showOnDisabled: true }}
                    disabled={isSelf}
                    onClick={() => setSuspending(u)}
                  />
                )}
                <Button
                  type="button"
                  icon="pi pi-trash"
                  rounded
                  text
                  severity="danger"
                  aria-label={`Delete ${fullName(u)}`}
                  tooltip={isSelf ? "You can't delete your own account" : "Delete"}
                  tooltipOptions={{ position: "top", showOnDisabled: true }}
                  disabled={isSelf}
                  onClick={() => setDeleting(u)}
                />
              </div>
            );
          }}
        />
      </DataTable>

      {editing && (
        <EditUserDialog
          user={editing}
          isSelf={editing.id === currentUserId}
          onClose={() => setEditing(null)}
          onSaved={(u) => done(`Saved changes to ${fullName(u)}.`)}
        />
      )}
      {suspending && (
        <SuspendUserDialog
          user={suspending}
          onClose={() => setSuspending(null)}
          onSuspended={() => done(`Suspended ${fullName(suspending)}. They've been signed out.`)}
        />
      )}
      {bulk === "suspend" && (
        <BulkActionDialog
          header={`Suspend ${selected.length} user${selected.length === 1 ? "" : "s"}?`}
          endpoint="/api/admin/users/bulk/suspend"
          items={selected.map((u) => ({ id: u.id, label: `${fullName(u)} (${u.email})` }))}
          confirmLabel="Suspend"
          icon="pi pi-ban"
          severity="warning"
          askReason
          onClose={() => setBulk(null)}
          onDone={(n) => done(`Suspended ${n} user${n === 1 ? "" : "s"}. They've been signed out.`)}
        >
          They&apos;ll be signed out everywhere and won&apos;t be able to sign in or use connected AI tools. Their data stays, and you can
          reactivate them at any time.
        </BulkActionDialog>
      )}
      {bulk === "reactivate" && (
        <BulkActionDialog
          header="Reactivate the suspended users?"
          endpoint="/api/admin/users/bulk/reactivate"
          items={selected.filter((u) => u.suspendedAt).map((u) => ({ id: u.id, label: `${fullName(u)} (${u.email})` }))}
          confirmLabel="Reactivate"
          icon="pi pi-replay"
          severity="success"
          onClose={() => setBulk(null)}
          onDone={(n) => done(`${n} user${n === 1 ? "" : "s"} can sign in again.`)}
        >
          These selected users are suspended. They&apos;ll be able to sign in again.
        </BulkActionDialog>
      )}
      {bulk === "delete" && (
        <BulkActionDialog
          header={`Delete ${selected.length} user${selected.length === 1 ? "" : "s"}?`}
          endpoint="/api/admin/users/bulk/delete"
          items={selected.map((u) => ({ id: u.id, label: `${fullName(u)} (${u.email})` }))}
          confirmLabel="Delete"
          icon="pi pi-trash"
          severity="danger"
          onClose={() => setBulk(null)}
          onDone={(n) => done(`Deleted ${n} user${n === 1 ? "" : "s"}.`)}
        >
          They&apos;ll be permanently deleted and signed out, with their data. This can&apos;t be undone.
        </BulkActionDialog>
      )}
      {deleting && (
        <DeleteUserDialog
          user={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => done(`Deleted ${fullName(deleting)}.`)}
        />
      )}
    </>
  );
}

const DIALOG_PROPS = {
  visible: true,
  modal: true,
  draggable: false,
  style: { width: "36rem" },
  breakpoints: { "640px": "95vw" },
} as const;

function EditUserDialog({
  user,
  isSelf,
  onClose,
  onSaved,
}: {
  user: User;
  isSelf: boolean;
  onClose: () => void;
  onSaved: (u: User) => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role>(user.role);
  const formId = `edit-user-${user.id}`;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = { ...Object.fromEntries(new FormData(e.currentTarget)), role } as Record<string, string>;
    // Send only what changed; a blank password means "keep the current one".
    const changes: Record<string, string> = {};
    for (const key of ["firstName", "lastName", "email", "role"] as const) {
      if (key === "role" && isSelf) continue;
      if (form[key] !== undefined && form[key].trim() !== user[key]) changes[key] = form[key];
    }
    if (form.password) {
      if (form.password !== form.confirmPassword) return setErrors(["Passwords do not match."]);
      changes.password = form.password;
    }
    if (!Object.keys(changes).length) return onClose();

    setBusy(true);
    setErrors([]);
    const result = await apiRequest<User>("PATCH", `/api/admin/users/${user.id}`, changes);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      {...DIALOG_PROPS}
      header={`Edit ${fullName(user)}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Save changes"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit}>
        <FormErrors errors={errors} />
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="edit-firstName">First name</label>
            <InputText id="edit-firstName" name="firstName" defaultValue={user.firstName} required maxLength={100} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="edit-lastName">Last name</label>
            <InputText id="edit-lastName" name="lastName" defaultValue={user.lastName} required maxLength={100} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="edit-email">Email</label>
          <InputText id="edit-email" name="email" type="email" defaultValue={user.email} required />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="edit-role">Role</label>
          <Dropdown
            inputId="edit-role"
            value={role}
            options={ROLE_OPTIONS}
            onChange={(e) => setRole(e.value as Role)}
            disabled={isSelf}
          />
          {isSelf && <small className="text-color-secondary">You can't change your own role.</small>}
        </div>
        <fieldset className="border-1 surface-border border-round p-3 m-0 flex flex-column gap-2">
          <legend className="px-2 font-medium">Reset password (optional)</legend>
          <div className="grid">
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="edit-password">New password</label>
              <Password
                inputId="edit-password"
                name="password"
                autoComplete="new-password"
                minLength={8}
                toggleMask
                className="w-full p-fluid"
                inputClassName="w-full"
              />
            </div>
            <div className="col-12 sm:col-6 flex flex-column gap-2">
              <label htmlFor="edit-confirmPassword">Confirm</label>
              <Password
                inputId="edit-confirmPassword"
                name="confirmPassword"
                autoComplete="new-password"
                minLength={8}
                feedback={false}
                toggleMask
                className="w-full p-fluid"
                inputClassName="w-full"
              />
            </div>
          </div>
          <small className="text-color-secondary">
            Leave blank to keep the current password. Setting one signs the user out everywhere.
          </small>
        </fieldset>
      </form>
    </Dialog>
  );
}

function DeleteUserDialog({ user, onClose, onDeleted }: { user: User; onClose: () => void; onDeleted: () => void }) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("DELETE", `/api/admin/users/${user.id}`);
    setBusy(false);
    if (result.ok) onDeleted();
    else setErrors(result.errors);
  }

  return (
    <Dialog
      {...DIALOG_PROPS}
      style={{ width: "28rem" }}
      header="Delete user?"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="button"
            label={busy ? "Deleting…" : "Delete user"}
            icon="pi pi-trash"
            severity="danger"
            onClick={confirmDelete}
            loading={busy}
          />
        </div>
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          <strong>{fullName(user)}</strong> ({user.email}) will be permanently deleted and signed out. This can't be
          undone.
        </p>
      </div>
    </Dialog>
  );
}

function SuspendUserDialog({ user, onClose, onSuspended }: { user: User; onClose: () => void; onSuspended: () => void }) {
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");

  async function confirmSuspend(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setErrors([]);
    const result = await apiRequest("POST", `/api/admin/users/${user.id}/suspend`, reason.trim() ? { reason: reason.trim() } : {});
    setBusy(false);
    if (result.ok) onSuspended();
    else setErrors(result.errors);
  }

  return (
    <Dialog
      {...DIALOG_PROPS}
      style={{ width: "30rem" }}
      header="Suspend access?"
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} autoFocus />
          <Button
            type="submit"
            form="suspend-user"
            label={busy ? "Suspending…" : "Suspend user"}
            icon="pi pi-ban"
            severity="warning"
            loading={busy}
          />
        </div>
      }
    >
      <form id="suspend-user" className="flex flex-column gap-3" onSubmit={confirmSuspend}>
        <FormErrors errors={errors} />
        <p className="m-0 line-height-3">
          <strong>{fullName(user)}</strong> ({user.email}) will be signed out everywhere and won&apos;t be able to sign in or
          use connected AI tools. Their data stays, and you can reactivate them at any time.
        </p>
        <div className="flex flex-column gap-2">
          <label htmlFor="suspend-reason">Reason (optional, only admins see it)</label>
          <InputTextarea
            id="suspend-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={500}
            autoResize
          />
        </div>
      </form>
    </Dialog>
  );
}
