"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { AdminPlaceholder } from "@/lib/types";
import { FormErrors } from "./form-errors";

/** Admin: fix a placeholder trader's name, email, phone or location. */
export function PlaceholderDialog({
  placeholder,
  onClose,
  onSaved,
}: {
  placeholder: AdminPlaceholder;
  onClose: () => void;
  onSaved: (p: AdminPlaceholder) => void;
}) {
  const [name, setName] = useState(placeholder.name);
  const [email, setEmail] = useState(placeholder.email);
  const [phone, setPhone] = useState(placeholder.phone ?? "");
  const [location, setLocation] = useState(placeholder.location ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "placeholder-form";
  const emailChanged = email.trim().toLowerCase() !== placeholder.email;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!name.trim()) problems.push("Enter their name.");
    if (!email.trim()) problems.push("Enter their email.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    setErrors([]);
    const r = await apiRequest<AdminPlaceholder>("PATCH", `/api/admin/placeholders/${placeholder.id}`, {
      name: name.trim(),
      email: email.trim(),
      phone,
      location,
    });
    setBusy(false);
    return r.ok ? onSaved(r.data) : setErrors(r.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={`Edit ${placeholder.name}`}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Save changes"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <small className="text-color-secondary line-height-3">
          New users who add them see these details. The {placeholder.traderCount} user{placeholder.traderCount === 1 ? "" : "s"} who already
          have them as a trader keep their own name and notes for them.
        </small>
        <div className="flex flex-column gap-2">
          <label htmlFor="placeholder-name">Name</label>
          <InputText id="placeholder-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="placeholder-email">Email</label>
          <InputText id="placeholder-email" type="email" value={email} maxLength={254} onChange={(e) => setEmail(e.target.value)} />
          {emailChanged && (
            <small className="text-color-secondary line-height-3">
              Their traders get the new email, and they&apos;re linked when someone joins with it instead.
              {placeholder.invite && " The pending invite still goes to the old email: invite them again after saving."}
            </small>
          )}
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="placeholder-phone">Phone (optional)</label>
            <InputText id="placeholder-phone" value={phone} maxLength={30} inputMode="tel" onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="placeholder-location">Location (optional)</label>
            <InputText id="placeholder-location" value={location} maxLength={100} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>
      </form>
    </Dialog>
  );
}
