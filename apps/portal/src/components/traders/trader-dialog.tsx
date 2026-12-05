"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Trader } from "@/lib/types";
import { FormErrors } from "../form-errors";

/** Add a trader (no `trader`), or edit one. */
export function TraderDialog({ trader, onClose, onSaved }: { trader?: Trader; onClose: () => void; onSaved: (t: Trader) => void }) {
  const [name, setName] = useState(trader?.name ?? "");
  const [phone, setPhone] = useState(trader?.phone ?? "");
  const [email, setEmail] = useState(trader?.email ?? "");
  const [location, setLocation] = useState(trader?.location ?? "");
  const [notes, setNotes] = useState(trader?.notes ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "trader-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return setErrors(["Enter the trader's name."]);
    const body = { name: name.trim(), phone, email, location, notes };
    setBusy(true);
    setErrors([]);
    const result = trader
      ? await apiRequest<Trader>("PATCH", `/api/traders/${trader.id}`, body)
      : await apiRequest<Trader>("POST", "/api/traders", body);
    setBusy(false);
    return result.ok ? onSaved(result.data) : setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={trader ? `Edit ${trader.name}` : "Add trader"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : trader ? "Save changes" : "Add trader"} icon="pi pi-check" loading={busy} />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {trader?.userId && (
          <small className="text-color-secondary line-height-3">
            <i className="pi pi-verified text-primary mr-1" />
            On AgriSync. These details are your own notes about them.
          </small>
        )}
        <div className="flex flex-column gap-2">
          <label htmlFor="trader-name">Name</label>
          <InputText id="trader-name" value={name} maxLength={100} placeholder="Person or business name" onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-phone">Phone (optional)</label>
            <InputText id="trader-phone" value={phone} maxLength={30} inputMode="tel" placeholder="07X XXX XXXX" onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-email">Email (optional)</label>
            <InputText id="trader-email" type="email" value={email} maxLength={254} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="trader-location">Location (optional)</label>
          <InputText id="trader-location" value={location} maxLength={100} placeholder="e.g. Dambulla" onChange={(e) => setLocation(e.target.value)} />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="trader-notes">Notes (optional)</label>
          <InputTextarea id="trader-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
      </form>
    </Dialog>
  );
}
