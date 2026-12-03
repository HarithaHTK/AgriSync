import { Tag } from "primereact/tag";

/** Marks uploaded history: read-only, and only the uploader sees it. */
export function ImportedTag() {
  return <Tag value="Uploaded" icon="pi pi-upload" severity="secondary" className="white-space-nowrap" title="Uploaded history: read-only, and only you see it." />;
}
