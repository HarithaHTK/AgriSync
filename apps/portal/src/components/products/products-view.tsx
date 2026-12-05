"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useMemo, useRef, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { exportData, type ExportFormat, fileDate, generatedAt } from "@/lib/export";
import { CONSUMPTION_UNITS, type ImportResult, type Product, type ProductCategory, type Viewer } from "@/lib/types";
import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { CsvImportDialog } from "../csv-import-dialog";
import { ExportDialog } from "../export-dialog";
import { SectionCard } from "../section-card";
import { CategoryDialog } from "./category-dialog";
import { ProductDialog } from "./product-dialog";

const ALL = "__all";
const NONE = "__none";
const formatDate = (iso: string) => new Date(iso).toLocaleDateString();

type Modal =
  | { kind: "product"; product?: Product }
  | { kind: "deleteProduct"; product: Product }
  | { kind: "category"; category?: ProductCategory }
  | { kind: "deleteCategory"; category: ProductCategory }
  | { kind: "import" }
  | { kind: "export" }
  | null;

const PRODUCT_TEMPLATE = [
  ["name", "category", "unit", "description"],
  ["Urea fertilizer", "Fertilizer", "kg", "46% nitrogen"],
  ["Tomato seeds", "Seeds", "packs", ""],
  ["Neem oil", "Pest control", "L", "Organic, cold-pressed"],
];

function importSummary(r: ImportResult, noun: string) {
  const parts = [`Imported ${r.imported} ${noun}${r.imported === 1 ? "" : "s"}`];
  if (r.createdCategories?.length) parts.push(`created ${r.createdCategories.length} new categor${r.createdCategories.length === 1 ? "y" : "ies"}`);
  if (r.createdProducts?.length) parts.push(`created ${r.createdProducts.length} new product${r.createdProducts.length === 1 ? "" : "s"}`);
  if (r.skipped) parts.push(`skipped ${r.skipped} rejected row${r.skipped === 1 ? "" : "s"}`);
  return parts.join(", ") + ".";
}

/** Products | Categories tabs. Rows come from the server page; after a change we router.refresh(). */
export function ProductsView({
  products,
  categories,
  viewer = "BUYER",
}: {
  products: Product[];
  categories: ProductCategory[];
  viewer?: Viewer;
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [tab, setTab] = useState(0);
  const [modal, setModal] = useState<Modal>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>(ALL);

  function done(message: string) {
    setModal(null);
    toast.current?.show({ severity: "success", summary: "Done", detail: message, life: 4000 });
    router.refresh();
  }

  const filterOptions = useMemo(
    () => [
      { label: "All categories", value: ALL },
      { label: "Uncategorized", value: NONE },
      ...categories.map((c) => ({ label: c.name, value: c.id })),
    ],
    [categories],
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        (categoryFilter === ALL ||
          (categoryFilter === NONE ? !p.category : p.category?.id === categoryFilter)) &&
        (!q || p.name.toLowerCase().includes(q) || (p.description ?? "").toLowerCase().includes(q)),
    );
  }, [products, search, categoryFilter]);

  const onProductsTab = tab === 0;
  const productPaging = usePagination(visible.length, `${search.trim()}|${categoryFilter}`);
  const categoryPaging = usePagination(categories.length);

  /** Columns match the import template (name, category, unit, description), so a CSV can be re-uploaded. */
  function exportProducts(format: ExportFormat) {
    const filter = [
      search.trim() && `Search: "${search.trim()}"`,
      categoryFilter !== ALL && `Category: ${filterOptions.find((o) => o.value === categoryFilter)?.label}`,
    ].filter(Boolean);
    return exportData(format, {
      filename: `agrisync-products-${fileDate()}`,
      title: "Products",
      subtitle: [`${visible.length} products${filter.length ? ` · ${filter.join(" · ")}` : ""}`, generatedAt()],
      sheetName: "Products",
      rows: visible,
      columns: [
        { header: "Name", csvHeader: "name", value: (p) => p.name, width: 30 },
        { header: "Category", csvHeader: "category", value: (p) => p.category?.name ?? "", width: 20 },
        { header: "Unit", csvHeader: "unit", value: (p) => p.unit, width: 8 },
        { header: "Description", csvHeader: "description", value: (p) => p.description ?? "", width: 40 },
        { header: "Added", csvHeader: "added", value: (p) => p.createdAt.slice(0, 10), width: 12 },
      ],
    });
  }

  function exportCategories(format: ExportFormat) {
    return exportData(format, {
      filename: `agrisync-categories-${fileDate()}`,
      title: "Product categories",
      subtitle: [`${categories.length} categories`, generatedAt()],
      sheetName: "Categories",
      rows: categories,
      columns: [
        { header: "Name", csvHeader: "name", value: (c) => c.name, width: 24 },
        { header: "Products", csvHeader: "products", value: (c) => c.productCount, type: "number", width: 10 },
        { header: "Added", csvHeader: "added", value: (c) => c.createdAt.slice(0, 10), width: 12 },
      ],
      totals: ["products"],
    });
  }

  return (
    <>
      <Toast ref={toast} />
      <SectionCard
        title={onProductsTab ? "Your products" : "Your categories"}
        actions={
          onProductsTab ? (
            <>
              <Button
                type="button"
                label="Download"
                icon="pi pi-download"
                outlined
                onClick={() => setModal({ kind: "export" })}
              />
              <Button
                type="button"
                label="Import CSV"
                icon="pi pi-upload"
                outlined
                onClick={() => setModal({ kind: "import" })}
              />
              <Button type="button" label="Add product" icon="pi pi-plus" onClick={() => setModal({ kind: "product" })} />
            </>
          ) : (
            <>
              <Button
                type="button"
                label="Download"
                icon="pi pi-download"
                outlined
                onClick={() => setModal({ kind: "export" })}
              />
              <Button type="button" label="Add category" icon="pi pi-plus" onClick={() => setModal({ kind: "category" })} />
            </>
          )
        }
        flush
      >
        <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)} className="app-tabs">
          <TabPanel header={<TabHeader label="Products" count={products.length} />}>
            <div className="flex flex-wrap gap-2 px-4 py-3">
              <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
                <InputIcon className="pi pi-search" />
                <InputText
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search products"
                  aria-label="Search products"
                  className="w-full"
                />
              </IconField>
              <Dropdown
                value={categoryFilter}
                options={filterOptions}
                onChange={(e) => setCategoryFilter(e.value)}
                aria-label="Filter by category"
                style={{ minWidth: "12rem" }}
              />
            </div>
            <DataTable
              value={visible}
              {...productPaging}
              dataKey="id"
              size="small"
              className="app-table"
              emptyMessage={products.length ? "No products match your filters." : "No products yet. Use “Add product” to create one."}
            >
              <Column header="Name" field="name" sortable className="font-medium" />
              <Column
                header="Category"
                field="category.name"
                sortable
                body={(p: Product) =>
                  p.category ? (
                    <Tag value={p.category.name} severity="success" />
                  ) : (
                    <span className="text-color-secondary">Uncategorized</span>
                  )
                }
              />
              <Column header="Unit" field="unit" sortable />
              <Column
                header="Description"
                field="description"
                body={(p: Product) =>
                  p.description ? (
                    <span className="line-height-3">{p.description}</span>
                  ) : (
                    <span className="text-color-secondary">—</span>
                  )
                }
                style={{ maxWidth: "24rem" }}
              />
              <Column header="Added" field="createdAt" sortable body={(p: Product) => formatDate(p.createdAt)} />
              <Column
                header={<span className="p-hidden-accessible">Actions</span>}
                align="right"
                body={(p: Product) => (
                  <RowActions
                    name={p.name}
                    onEdit={() => setModal({ kind: "product", product: p })}
                    onDelete={() => setModal({ kind: "deleteProduct", product: p })}
                  />
                )}
              />
            </DataTable>
          </TabPanel>

          <TabPanel header={<TabHeader label="Categories" count={categories.length} />}>
            <p className="text-color-secondary m-0 px-4 py-3 line-height-3">
              Group your products into categories. Deleting a category keeps its products, uncategorized.
            </p>
            <DataTable
              value={categories}
              {...categoryPaging}
              dataKey="id"
              size="small"
              className="app-table"
              emptyMessage="No categories yet. Use “Add category” to create one."
            >
              <Column header="Name" field="name" sortable className="font-medium" />
              <Column
                header="Products"
                field="productCount"
                sortable
                body={(c: ProductCategory) => <Tag value={String(c.productCount)} severity="secondary" rounded />}
              />
              <Column header="Added" field="createdAt" sortable body={(c: ProductCategory) => formatDate(c.createdAt)} />
              <Column
                header={<span className="p-hidden-accessible">Actions</span>}
                align="right"
                body={(c: ProductCategory) => (
                  <RowActions
                    name={c.name}
                    editLabel="Rename"
                    onEdit={() => setModal({ kind: "category", category: c })}
                    onDelete={() => setModal({ kind: "deleteCategory", category: c })}
                  />
                )}
              />
            </DataTable>
          </TabPanel>
        </TabView>
      </SectionCard>

      {modal?.kind === "export" && (
        <ExportDialog
          title={onProductsTab ? "Download products" : "Download categories"}
          rowCount={onProductsTab ? visible.length : categories.length}
          noun={onProductsTab ? "products" : "categories"}
          onExport={(format) => (onProductsTab ? exportProducts(format) : exportCategories(format))}
          onClose={() => setModal(null)}
        >
          {onProductsTab && (search || categoryFilter !== ALL) && (
            <small className="text-color-secondary">
              Only the products matching your current search and category filter are included.
            </small>
          )}
        </ExportDialog>
      )}
      {modal?.kind === "import" && (
        <CsvImportDialog
          title="Import products from CSV"
          templateName="products-template.csv"
          templateRows={PRODUCT_TEMPLATE}
          previewEndpoint="/api/products/import/preview"
          importEndpoint="/api/products/import"
          noun="products"
          help={
            <ul className="m-0 pl-3">
              <li>
                <strong>name</strong> (required). Names you already have, or repeat in the file, are rejected.
              </li>
              <li>
                <strong>category</strong> (optional). New category names are created for you.
              </li>
              <li>
                <strong>unit</strong> (required): {CONSUMPTION_UNITS.join(", ")}.
              </li>
              <li>
                <strong>description</strong> (optional, up to 500 characters).
              </li>
              <li>Up to 1,000 rows and 1 MB per file.</li>
            </ul>
          }
          onClose={() => setModal(null)}
          onImported={(r) => done(importSummary(r, "product"))}
        />
      )}
      {modal?.kind === "product" && (
        <ProductDialog
          product={modal.product}
          categories={categories}
          onClose={() => setModal(null)}
          onSaved={(p) => done(modal.product ? `Saved changes to ${p.name}.` : `Added ${p.name}.`)}
        />
      )}
      {modal?.kind === "deleteProduct" && (
        <ConfirmDeleteDialog
          header="Delete this product?"
          confirmLabel="Yes, delete product"
          summary={[
            { label: "Product", value: modal.product.name },
            { label: "Category", value: modal.product.category?.name ?? "Uncategorized" },
            { label: "Default unit", value: modal.product.unit },
          ]}
          note={
            viewer !== "BUYER"
              ? "This can't be undone. Your stock, orders and prices keep their records."
              : "This can't be undone. Consumption you already recorded for it is kept and still shows its name."
          }
          endpoint={`/api/products/${modal.product.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted ${modal.product.name}.`)}
        >
          You&apos;re about to permanently remove this product from your list:
        </ConfirmDeleteDialog>
      )}
      {modal?.kind === "category" && (
        <CategoryDialog
          category={modal.category}
          onClose={() => setModal(null)}
          onSaved={(c) => done(modal.category ? `Renamed category to ${c.name}.` : `Added category ${c.name}.`)}
        />
      )}
      {modal?.kind === "deleteCategory" && (
        <ConfirmDeleteDialog
          header="Delete this category?"
          confirmLabel="Yes, delete category"
          summary={[
            { label: "Category", value: modal.category.name },
            { label: "Products in it", value: String(modal.category.productCount) },
          ]}
          note={
            modal.category.productCount > 0
              ? `This can't be undone. Its ${modal.category.productCount} ${modal.category.productCount === 1 ? "product stays in your list" : "products stay in your list"}, marked Uncategorized.`
              : "This can't be undone."
          }
          endpoint={`/api/product-categories/${modal.category.id}`}
          onClose={() => setModal(null)}
          onDeleted={() => done(`Deleted category ${modal.category.name}.`)}
        >
          You&apos;re about to permanently delete this category:
        </ConfirmDeleteDialog>
      )}
    </>
  );
}

function TabHeader({ label, count }: { label: string; count: number }) {
  return (
    <span className="flex align-items-center gap-2">
      {label}
      <Tag value={String(count)} severity="secondary" rounded />
    </span>
  );
}

function RowActions({
  name,
  editLabel = "Edit",
  onEdit,
  onDelete,
}: {
  name: string;
  editLabel?: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex justify-content-end gap-2">
      <Button
        type="button"
        icon="pi pi-pencil"
        rounded
        text
        aria-label={`${editLabel} ${name}`}
        tooltip={editLabel}
        tooltipOptions={{ position: "top" }}
        onClick={onEdit}
      />
      <Button
        type="button"
        icon="pi pi-trash"
        rounded
        text
        severity="danger"
        aria-label={`Delete ${name}`}
        tooltip="Delete"
        tooltipOptions={{ position: "top" }}
        onClick={onDelete}
      />
    </div>
  );
}
