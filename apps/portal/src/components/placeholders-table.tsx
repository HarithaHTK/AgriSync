"use client";

import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Column } from "primereact/column";
import { DataTable } from "primereact/datatable";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Tag } from "primereact/tag";
import { useMemo, useState } from "react";
import { usePagination } from "@/lib/pagination";
import { type AdminPlaceholder, ROLE_LABELS } from "@/lib/types";
import { InviteUserDialog } from "./invite-user-dialog";

const formatDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

/**
 * Traders users added who aren't on AgriSync yet, with an Invite button each. Accepting the invite creates their
 * account, and every trader pointing at the placeholder links to it.
 */
export function PlaceholdersTable({ placeholders }: { placeholders: AdminPlaceholder[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [inviting, setInviting] = useState<AdminPlaceholder | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? placeholders.filter((p) => [p.name, p.email, p.phone ?? "", p.location ?? "", p.addedBy?.name ?? ""].some((s) => s.toLowerCase().includes(q)))
      : placeholders;
  }, [placeholders, search]);
  const paging = usePagination(visible.length, search.trim());

  const [first, ...rest] = (inviting?.name ?? "").trim().split(/\s+/);

  return (
    <>
      <div className="flex flex-wrap align-items-center gap-2 px-4 py-3">
        <IconField iconPosition="left" className="flex-1" style={{ minWidth: "14rem" }}>
          <InputIcon className="pi pi-search" />
          <InputText value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search placeholders" aria-label="Search placeholders" className="w-full" />
        </IconField>
      </div>
      <DataTable
        value={visible}
        {...paging}
        dataKey="id"
        size="small"
        className="app-table"
        emptyMessage={placeholders.length ? "No placeholders match your search." : "No placeholders. Everyone users added as a trader is on AgriSync."}
      >
        <Column
          header="Placeholder"
          field="name"
          sortable
          body={(p: AdminPlaceholder) => (
            <span className="flex flex-column gap-1">
              <span className="font-medium">{p.name}</span>
              <small className="text-color-secondary">{[p.email, p.phone].filter(Boolean).join(" · ")}</small>
              {p.location && (
                <small className="text-color-secondary">
                  <i className="pi pi-map-marker text-xs mr-1" />
                  {p.location}
                </small>
              )}
            </span>
          )}
        />
        <Column
          header="In traders of"
          field="traderCount"
          sortable
          body={(p: AdminPlaceholder) => `${p.traderCount} user${p.traderCount === 1 ? "" : "s"}`}
        />
        <Column
          header="Added by"
          body={(p: AdminPlaceholder) =>
            p.addedBy ? (
              <span className="flex flex-column">
                <span>{p.addedBy.name}</span>
                <small className="text-color-secondary">{formatDate(p.createdAt)}</small>
              </span>
            ) : (
              <span className="text-color-secondary">Deleted account · {formatDate(p.createdAt)}</span>
            )
          }
        />
        <Column
          header="Invite"
          body={(p: AdminPlaceholder) =>
            p.invite ? (
              <span className="flex flex-column gap-1 align-items-start">
                <Tag value={`Invited as ${ROLE_LABELS[p.invite.role]}`} severity="info" icon="pi pi-envelope" />
                <small className="text-color-secondary">Until {formatDate(p.invite.expiresAt)}</small>
              </span>
            ) : (
              <Tag value="Not invited" severity="secondary" />
            )
          }
        />
        <Column
          header={<span className="p-hidden-accessible">Actions</span>}
          align="right"
          body={(p: AdminPlaceholder) => (
            <Button
              type="button"
              label={p.invite ? "Invite again" : "Invite"}
              icon="pi pi-user-plus"
              size="small"
              outlined={!!p.invite}
              onClick={() => setInviting(p)}
            />
          )}
        />
      </DataTable>
      {inviting && (
        <InviteUserDialog
          prefill={{
            email: inviting.email,
            firstName: first || undefined,
            lastName: rest.join(" ") || undefined,
            role: inviting.invite?.role,
            note: `${inviting.name} is in ${inviting.traderCount} user${inviting.traderCount === 1 ? "'s" : "s'"} traders. When they accept, those traders link to their new account.${
              inviting.invite ? " This replaces the pending invite: its link stops working." : ""
            }`,
          }}
          onClose={() => setInviting(null)}
          onCreated={() => router.refresh()}
        />
      )}
    </>
  );
}
