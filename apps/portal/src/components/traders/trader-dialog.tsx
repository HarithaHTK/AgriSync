"use client";

import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Trader, TraderInvite } from "@/lib/types";
import { FormErrors } from "../form-errors";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Add a trader (no `trader`), optionally inviting them, or edit a saved one. The email is required: it links the entry
 * to their AgriSync account, now or when they join.
 */
export function TraderDialog({
  trader,
  onClose,
  onSaved,
}: {
  trader?: Trader;
  onClose: () => void;
  /** `invite` is set when they were invited while being added. */
  onSaved: (t: Trader, invite?: TraderInvite) => void;
}) {
  const [name, setName] = useState(trader?.name ?? "");
  const [phone, setPhone] = useState(trader?.phone ?? "");
  const [email, setEmail] = useState(trader?.email ?? "");
  const [location, setLocation] = useState(trader?.location ?? "");
  const [products, setProducts] = useState(trader?.products ?? "");
  const [notes, setNotes] = useState(trader?.notes ?? "");
  const [invite, setInvite] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "trader-form";
  const onAgriSync = !!trader && trader.tab !== "NOT_ON_AGRISYNC";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems = [
      !name.trim() && "Enter the trader's name.",
      !email.trim() ? "Enter the trader's email: it's how they're linked to AgriSync." : !EMAIL.test(email.trim()) && "Enter a valid email address.",
    ].filter((p): p is string => !!p);
    if (problems.length) return setErrors(problems);
    const body = { name: name.trim(), phone, email: email.trim(), location, products, notes };
    setBusy(true);
    setErrors([]);
    if (trader?.contactId) {
      const result = await apiRequest<Trader>("PATCH", `/api/traders/${trader.contactId}`, body);
      setBusy(false);
      return result.ok ? onSaved(result.data) : setErrors(result.errors);
    }
    const result = await apiRequest<Trader | TraderInvite>("POST", "/api/traders", { ...body, invite });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    if ("token" in result.data) onSaved(result.data.trader, result.data);
    else onSaved(result.data);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={trader?.contactId ? `Edit ${trader.name}` : trader ? `Save ${trader.name}` : "Add trader"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : trader?.contactId ? "Save changes" : invite ? "Add and invite" : "Add trader"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {onAgriSync && (
          <small className="text-color-secondary line-height-3">
            <i className="pi pi-verified text-primary mr-1" />
            On AgriSync. These details are your own notes about them. Changing the email links this entry to whoever has that email.
          </small>
        )}
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-name">Name</label>
            <InputText id="trader-name" value={name} maxLength={100} placeholder="Person or business name" onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-email">Email</label>
            <InputText id="trader-email" type="email" value={email} maxLength={254} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <small className="text-color-secondary line-height-3 -mt-2">
          We use the email to link them to their AgriSync account. If they aren&apos;t on AgriSync yet, they&apos;re linked the moment they sign up with it.
        </small>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-phone">Phone (optional)</label>
            <InputText id="trader-phone" value={phone} maxLength={30} inputMode="tel" placeholder="07X XXX XXXX" onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="trader-location">Location (optional)</label>
            <InputText id="trader-location" value={location} maxLength={100} placeholder="e.g. Nuwara Eliya" onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="trader-products">Products (optional)</label>
          <InputText id="trader-products" value={products} maxLength={200} placeholder="e.g. Carrots, leeks" onChange={(e) => setProducts(e.target.value)} />
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="trader-notes">Notes (optional)</label>
          <InputTextarea id="trader-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
        {!trader?.contactId && !onAgriSync && (
          <div className="flex align-items-start gap-2">
            <Checkbox inputId="trader-invite" checked={invite} onChange={(e) => setInvite(!!e.checked)} />
            <label htmlFor="trader-invite" className="line-height-3">
              Invite them to join AgriSync
              <small className="block text-color-secondary">
                If they aren&apos;t on AgriSync yet, you&apos;ll get a link to share. When they sign up, they&apos;re linked to this entry.
              </small>
            </label>
          </div>
        )}
      </form>
    </Dialog>
  );
}
