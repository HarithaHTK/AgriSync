"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { fullName, ROLE_LABELS, type Role, type User } from "@/lib/types";

const ROLES = Object.keys(ROLE_LABELS) as Role[];

/**
 * Admin users table with Edit / Delete. Rows come from the server page; after a change we
 * router.refresh() so the page refetches from the backend (the backend enforces every rule).
 */
export function UsersTable({ users, currentUserId }: { users: User[]; currentUserId: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function done(message: string) {
    setEditing(null);
    setDeleting(null);
    setNotice(message);
    router.refresh();
  }

  return (
    <>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Joined</th>
              <th className="actions-col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              return (
                <tr key={u.id}>
                  <td>
                    {fullName(u)}
                    {isSelf && <small className="you"> (you)</small>}
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <span className={`role role-${u.role.toLowerCase()}`}>{ROLE_LABELS[u.role]}</span>
                  </td>
                  <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td className="actions-col">
                    <div className="row-actions">
                      <button type="button" className="btn-secondary" onClick={() => setEditing(u)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn-danger-outline"
                        onClick={() => setDeleting(u)}
                        disabled={isSelf}
                        title={isSelf ? "You can't delete your own account" : undefined}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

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

/**
 * Native <dialog> opened as a modal: focus trapping, Esc to close and the backdrop come for free.
 * The parent closes it by unmounting it; removing an open dialog from the DOM also closes it.
 * (No dialog.close() in an effect cleanup: under Strict Mode's mount→cleanup→mount, that fires
 * the async "close" event → onClose → the parent unmounts the dialog right after opening it.)
 */
function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-labelledby="modal-title">
      <h2 id="modal-title">{title}</h2>
      {children}
    </dialog>
  );
}

function Errors({ errors }: { errors: string[] }) {
  if (!errors.length) return null;
  return (
    <div className="form-error" role="alert">
      {errors.map((m) => (
        <p key={m}>{m}</p>
      ))}
    </div>
  );
}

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

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    // Send only what changed; a blank password means "keep the current one".
    const changes: Record<string, string> = {};
    for (const key of ["firstName", "lastName", "email", "role"] as const) {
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
    <Modal title={`Edit ${fullName(user)}`} onClose={onClose}>
      <form className="modal-form" onSubmit={onSubmit}>
        <Errors errors={errors} />
        <div className="field-row">
          <label>
            First name
            <input name="firstName" defaultValue={user.firstName} required maxLength={100} />
          </label>
          <label>
            Last name
            <input name="lastName" defaultValue={user.lastName} required maxLength={100} />
          </label>
        </div>
        <label>
          Email
          <input name="email" type="email" defaultValue={user.email} required />
        </label>
        <label>
          Role
          <select name="role" defaultValue={user.role} disabled={isSelf}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          {isSelf && <small>You can't change your own role.</small>}
        </label>
        <fieldset className="password-reset">
          <legend>Reset password (optional)</legend>
          <div className="field-row">
            <label>
              New password
              <input name="password" type="password" autoComplete="new-password" minLength={8} />
            </label>
            <label>
              Confirm
              <input name="confirmPassword" type="password" autoComplete="new-password" minLength={8} />
            </label>
          </div>
          <small>Leave blank to keep the current password. Setting one signs the user out everywhere.</small>
        </fieldset>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
    </Modal>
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
    <Modal title="Delete user?" onClose={onClose}>
      <div className="modal-form">
        <Errors errors={errors} />
        <p>
          <strong>{fullName(user)}</strong> ({user.email}) will be permanently deleted and signed out. This can't be
          undone.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={confirmDelete} disabled={busy}>
            {busy ? "Deleting…" : "Delete user"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
