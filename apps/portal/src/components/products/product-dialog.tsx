"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import { CONSUMPTION_UNITS, type Product, type ProductCategory } from "@/lib/types";
import { FormErrors } from "../form-errors";

const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));

/** Create (no `product`) or edit a product. */
export function ProductDialog({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product?: Product;
  categories: ProductCategory[];
  onClose: () => void;
  onSaved: (p: Product) => void;
}) {
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState<string | null>(product?.category?.id ?? null);
  const [unit, setUnit] = useState(product?.unit ?? "kg");
  const [description, setDescription] = useState(product?.description ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "product-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return setErrors(["Enter a product name."]);
    setBusy(true);
    setErrors([]);
    const body = { name: name.trim(), categoryId, unit, description: description.trim() || null };
    const result = product
      ? await apiRequest<Product>("PATCH", `/api/products/${product.id}`, body)
      : await apiRequest<Product>("POST", "/api/products", body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "34rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={product ? `Edit ${product.name}` : "Add product"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : product ? "Save changes" : "Add product"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="product-name">Name</label>
          <InputText
            id="product-name"
            value={name}
            maxLength={100}
            placeholder="e.g. Urea fertilizer"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="grid">
          <div className="col-12 sm:col-8 flex flex-column gap-2">
            <label htmlFor="product-category">Category</label>
            <Dropdown
              inputId="product-category"
              value={categoryId}
              options={categories}
              optionLabel="name"
              optionValue="id"
              placeholder={categories.length ? "Uncategorized" : "No categories yet"}
              showClear
              filter={categories.length > 8}
              onChange={(e) => setCategoryId((e.value as string | undefined) ?? null)}
            />
          </div>
          <div className="col-12 sm:col-4 flex flex-column gap-2">
            <label htmlFor="product-unit">Default unit</label>
            <Dropdown inputId="product-unit" value={unit} options={UNIT_OPTIONS} onChange={(e) => setUnit(e.value)} />
          </div>
        </div>
        <div className="flex flex-column gap-2">
          <label htmlFor="product-description">
            Description <span className="text-color-secondary">(optional)</span>
          </label>
          <InputTextarea
            id="product-description"
            value={description}
            maxLength={500}
            rows={3}
            autoResize
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
