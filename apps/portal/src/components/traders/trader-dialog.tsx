"use client";

import { Button } from "primereact/button";
import { Checkbox } from "primereact/checkbox";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Supplier, SupplierInvite } from "@/lib/types";
import { FormErrors } from "../form-errors";

/** Add a supplier (no `supplier`), optionally inviting them to AgriSync, or edit one. */
export function SupplierDialog({
  supplier,
  onClose,
  onSaved,
}: {
  supplier?: Supplier;
  onClose: () => void;
  /** `invite` is set when they were invited while being added. */
  onSaved: (s: Supplier, invite?: SupplierInvite) => void;
}) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [location, setLocation] = useState(supplier?.location ?? "");
  const [products, setProducts] = useState(supplier?.products ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [invite, setInvite] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "supplier-form";
  const linked = !!supplier?.seller;

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return setErrors(["Enter the supplier's name."]);
    const body = { name: name.trim(), phone, email, location, products, notes };
    setBusy(true);
    setErrors([]);
    if (supplier) {
      const result = await apiRequest<Supplier>("PATCH", `/api/suppliers/${supplier.id}`, body);
      setBusy(false);
      return result.ok ? onSaved(result.data) : setErrors(result.errors);
    }
    const result = await apiRequest<Supplier | SupplierInvite>("POST", "/api/suppliers", { ...body, invite });
    setBusy(false);
    if (!result.ok) return setErrors(result.errors);
    if ("token" in result.data) onSaved(result.data.supplier, result.data);
    else onSaved(result.data);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "36rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={supplier ? `Edit ${supplier.name}` : "Add supplier"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : supplier ? "Save changes" : invite ? "Add and invite" : "Add supplier"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        {linked && (
          <small className="text-color-secondary line-height-3">
            <i className="pi pi-verified text-primary mr-1" />
            On AgriSync as {supplier!.seller!.firstName} {supplier!.seller!.lastName}. These details are your own notes about them.
          </small>
        )}
        <div className="flex flex-column gap-2">
          <label htmlFor="supplier-name">Name</label>
          <InputText id="supplier-name" value={name} maxLength={100} placeholder="Person or business name" onChange={(e) => setName(e.target.value)} autoFocus />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supplier-phone">Phone (optional)</label>
            <InputText id="supplier-phone" value={phone} maxLength={30} inputMode="tel" placeholder="07X XXX XXXX" onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supplier-email">Email (optional)</label>
            <InputText id="supplier-email" type="email" value={email} maxLength={254} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div className="grid">
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supplier-location">Location (optional)</label>
            <InputText id="supplier-location" value={location} maxLength={100} placeholder="e.g. Nuwara Eliya" onChange={(e) => setLocation(e.target.value)} />
          </div>
          <div className="col-12 sm:col-6 flex flex-column gap-2">
            <label htmlFor="supplier-products">Products (optional)</label>
            <InputText id="supplier-products" value={products} maxLength={200} placeholder="e.g. Carrots, leeks" onChange={(e) => setProducts(e.target.value)} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="supplier-notes">Notes (optional)</label>
          <InputTextarea id="supplier-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
        </div>
        {!supplier && (
          <div className="flex align-items-start gap-2">
            <Checkbox inputId="supplier-invite" checked={invite} onChange={(e) => setInvite(!!e.checked)} />
            <label htmlFor="supplier-invite" className="line-height-3">
              Invite them to join AgriSync as a seller
              <small className="block text-color-secondary">You&apos;ll get a link to share. When they sign up with it, they&apos;re linked to this supplier.</small>
            </label>
          </div>
        )}
      </form>
    </Dialog>
  );
}
