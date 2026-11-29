"use client";

import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { ProductCategory } from "@/lib/types";
import { FormErrors } from "../form-errors";

/** Create (no `category`) or rename a product category. */
export function CategoryDialog({
  category,
  onClose,
  onSaved,
}: {
  category?: ProductCategory;
  onClose: () => void;
  onSaved: (c: ProductCategory) => void;
}) {
  const [name, setName] = useState(category?.name ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "category-form";

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!name.trim()) return setErrors(["Enter a category name."]);
    if (category && name.trim() === category.name) return onClose();
    setBusy(true);
    setErrors([]);
    const body = { name: name.trim() };
    const result = category
      ? await apiRequest<ProductCategory>("PATCH", `/api/product-categories/${category.id}`, body)
      : await apiRequest<ProductCategory>("POST", "/api/product-categories", body);
    setBusy(false);
    if (result.ok) onSaved(result.data);
    else setErrors(result.errors);
  }

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "26rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={category ? "Rename category" : "Add category"}
      onHide={() => !busy && onClose()}
      footer={
        <div className="flex justify-content-end gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button
            type="submit"
            form={formId}
            label={busy ? "Saving…" : category ? "Save" : "Add category"}
            icon="pi pi-check"
            loading={busy}
          />
        </div>
      }
    >
      <form id={formId} className="flex flex-column gap-3" onSubmit={onSubmit} noValidate>
        <FormErrors errors={errors} />
        <div className="flex flex-column gap-2">
          <label htmlFor="category-name">Name</label>
          <InputText
            id="category-name"
            value={name}
            maxLength={60}
            placeholder="e.g. Fertilizer"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
        </div>
      </form>
    </Dialog>
  );
}
