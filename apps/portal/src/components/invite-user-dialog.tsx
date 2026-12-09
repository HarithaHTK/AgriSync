"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { type CreatedAccountInvite, ROLE_LABELS, type Role } from "@/lib/types";
import { FormErrors } from "./form-errors";

const ROLE_OPTIONS = (Object.keys(ROLE_LABELS) as Role[]).map((r) => ({ label: ROLE_LABELS[r], value: r }));

const DIALOG_PROPS = { visible: true, modal: true, draggable: false, breakpoints: { "640px": "95vw" } } as const;

/** Pre-filled invite details, e.g. for a placeholder trader. The email is then fixed. */
export interface InvitePrefill {
  email: string;
  firstName?: string;
  lastName?: string;
  role?: Role;
  /** Shown above the form. */
  note?: string;
}

/** "Invite user": asks for email, names and role, then shows the one-time link to send. */
export function InviteUserDialog({ onClose, onCreated, prefill }: { onClose: () => void; onCreated: () => void; prefill?: InvitePrefill }) {
  const [created, setCreated] = useState<CreatedAccountInvite | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<Role>(prefill?.role ?? "BUYER");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setErrors([]);
    const result = await apiRequest<CreatedAccountInvite>("POST", "/api/admin/invites", {
      email: prefill?.email ?? form.email,
      firstName: form.firstName,
      lastName: form.lastName,
      role,
    });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    setCreated(result.data);
    onCreated();
  }

  if (created) return <InviteLinkDialog created={created} onClose={onClose} />;

  return (
    <Dialog
      {...DIALOG_PROPS}
      style={{ width: "34rem" }}
      header={prefill ? `Invite ${prefill.email}` : "Invite a user"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form="invite-user" label={busy ? "Creating…" : "Create invite link"} icon="pi pi-link" loading={busy} />
        </div>
      }
    >
      <form id="invite-user" className="flex flex-column gap-3" onSubmit={onSubmit}>
        <FormErrors errors={errors} />
        {prefill?.note && <small className="text-color-secondary line-height-3">{prefill.note}</small>}
        <div className="flex flex-column gap-2">
          <label htmlFor="invite-email">Email</label>
          <InputText
            id="invite-email"
            name="email"
            type="email"
            required
            maxLength={254}
            autoFocus={!prefill}
            defaultValue={prefill?.email}
            disabled={!!prefill}
          />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="invite-firstName">First name (optional)</label>
            <InputText id="invite-firstName" name="firstName" maxLength={100} defaultValue={prefill?.firstName} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="invite-lastName">Last name (optional)</label>
            <InputText id="invite-lastName" name="lastName" maxLength={100} defaultValue={prefill?.lastName} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="invite-role">Role</label>
          <Dropdown inputId="invite-role" value={role} options={ROLE_OPTIONS} onChange={(e) => setRole(e.value as Role)} />
          {role === "ADMIN" && <small className="app-error-text">Admins can manage every account, including yours.</small>}
        </div>
        <small className="text-color-secondary line-height-3">
          You&apos;ll get a link to send them. They choose their own password and get the role you picked.
        </small>
      </form>
    </Dialog>
  );
}

/** Shows an invite's one-time link with Copy, WhatsApp and email. The link can't be shown again, only renewed. */
export function InviteLinkDialog({ created, onClose }: { created: CreatedAccountInvite; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const { invite, token } = created;
  const url = `${window.location.origin}/invite/${encodeURIComponent(token)}`;
  const message = `${invite.firstName ? `Hi ${invite.firstName}, you're` : "You're"} invited to join AgriSync as a ${ROLE_LABELS[invite.role].toLowerCase()}. Create your account here: ${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard can be blocked (e.g. no HTTPS); the link is selectable in the field.
    }
  }

  return (
    <Dialog
      {...DIALOG_PROPS}
      style={{ width: "34rem" }}
      header={`Invite link for ${invite.email}`}
      onHide={onClose}
      footer={<Button type="button" label="Done" onClick={onClose} autoFocus />}
    >
      <div className="flex flex-column gap-3">
        <p className="m-0 line-height-3">
          Send this link to <strong>{invite.email}</strong>. It creates a <strong>{ROLE_LABELS[invite.role]}</strong> account
          and works once, until {new Date(invite.expiresAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}.
        </p>
        <div className="p-inputgroup">
          <InputText value={url} readOnly aria-label="Invite link" onFocus={(e) => e.target.select()} />
          <Button type="button" icon={copied ? "pi pi-check" : "pi pi-copy"} label={copied ? "Copied" : "Copy"} onClick={copy} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
            <Button type="button" label="Share on WhatsApp" icon="pi pi-whatsapp" severity="success" outlined size="small" />
          </a>
          <a href={`mailto:${invite.email}?subject=${encodeURIComponent("Your AgriSync invitation")}&body=${encodeURIComponent(message)}`}>
            <Button type="button" label="Email" icon="pi pi-envelope" outlined size="small" />
          </a>
        </div>
        <small className="text-color-secondary line-height-3">
          This link is shown only now. If it&apos;s lost, use “New link” in Pending invites.
        </small>
      </div>
    </Dialog>
  );
}
