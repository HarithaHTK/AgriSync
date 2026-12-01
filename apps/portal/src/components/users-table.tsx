"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { Tag, type TagProps } from "primereact/tag";
import { Toast } from "primereact/toast";
import { type FormEvent, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { fullName, ROLE_LABELS, type Role, type User } from "@/lib/types";
import { FormErrors } from "./form-errors";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ label: ROLE_LABELS[r], value: r }));
const ROLE_SEVERITY: Record<Role, TagProps["severity"]> = { ADMIN: "danger", BUYER: "success", SELLER: "info", SUPPLIER: "warning" };

const formatDate = (iso: string) => new Date(iso).toLocaleDateString();

/**
 * Admin users table with Edit / Delete. Rows come from the server page; after a change we
 * router.refresh() so the page refetches from the backend (the backend enforces every rule).
 */
export function UsersTable({ users, currentUserId }: { users: User[]; currentUserId: string }) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);

  function done(message: string) {
    setEditing(null);
    setDeleting(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  return (
    <>
      <Toast ref={toast} />
      <DataTable value={users} dataKey="id" size="small" emptyMessage="No users found." className="app-table">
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
        <Column header="Joined" field="createdAt" sortable body={(u: User) => formatDate(u.createdAt)} />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(u: User) => {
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
