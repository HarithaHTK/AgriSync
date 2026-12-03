"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { ProgressSpinner } from "primereact/progressspinner";
import { Tag } from "primereact/tag";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { SellerDetails } from "@/lib/types";
import { DetailList } from "../detail-list";
import { FormErrors } from "../form-errors";

/** A seller's basic details and their requests to the buyer, with Add to / Remove from my suppliers. */
export function SellerDetailsDialog({ sellerId, onClose }: { sellerId: string; onClose: () => void }) {
  const router = useRouter();
  const [seller, setSeller] = useState<SellerDetails | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    apiRequest<SellerDetails>("GET", `/api/suppliers/sellers/${sellerId}`).then((r) => {
      if (!live) return;
      if (r.ok) setSeller(r.data);
      else setErrors(r.errors);
    });
    return () => {
      live = false;
    };
  }, [sellerId]);

  async function add() {
    if (!seller) return;
    setBusy(true);
    setErrors([]);
    const r = await apiRequest<{ id: string }>("POST", "/api/suppliers/from-seller", { sellerId: seller.id });
    setBusy(false);
    if (!r.ok) return setErrors(r.errors);
    setSeller({ ...seller, supplierId: r.data.id });
    setNotice(`Added ${seller.firstName} to your suppliers.`);
    router.refresh();
  }

  async function remove() {
    if (!seller?.supplierId) return;
    setBusy(true);
    setErrors([]);
    const r = await apiRequest("DELETE", `/api/suppliers/${seller.supplierId}`);
    setBusy(false);
    setConfirmRemove(false);
    if (!r.ok) return setErrors(r.errors);
    setSeller({ ...seller, supplierId: null });
    setNotice(`Removed ${seller.firstName} from your suppliers.`);
    router.refresh();
  }

  const name = seller ? `${seller.firstName} ${seller.lastName}` : "Seller";
  const inList = !!seller?.supplierId;

  return (
    <Dialog
      visible
      modal
      draggable={false}
      style={{ width: "30rem" }}
      breakpoints={{ "640px": "95vw" }}
      header={
        <span className="flex align-items-center gap-2">
          {name}
          {inList && <Tag value="In your suppliers" icon="pi pi-check" severity="success" />}
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        seller && (
          <div className="flex justify-content-between align-items-center gap-2 flex-wrap">
            {inList ? (
              confirmRemove ? (
                <span className="flex align-items-center gap-2">
                  <span className="text-sm">Remove from your suppliers?</span>
                  <Button type="button" label="Keep" size="small" severity="secondary" outlined onClick={() => setConfirmRemove(false)} disabled={busy} />
                  <Button type="button" label="Remove" size="small" severity="danger" onClick={remove} loading={busy} />
                </span>
              ) : (
                <Button type="button" label="Remove from my suppliers" icon="pi pi-user-minus" severity="danger" text onClick={() => setConfirmRemove(true)} disabled={busy} />
              )
            ) : (
              <Button type="button" label="Add to my suppliers" icon="pi pi-user-plus" onClick={add} loading={busy} />
            )}
            {!confirmRemove && <Button type="button" label="Close" severity="secondary" outlined onClick={onClose} disabled={busy} />}
          </div>
        )
      }
    >
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />
        {!seller && !errors.length && (
          <div className="flex justify-content-center py-4">
            <ProgressSpinner style={{ width: "2.5rem", height: "2.5rem" }} strokeWidth="4" aria-label="Loading" />
          </div>
        )}
        {seller && (
          <>
            {notice && (
              <small className="text-color-secondary">
                <i className="pi pi-check-circle text-green-500 mr-1" />
                {notice} {inList && <Link href="/dashboard/suppliers">View suppliers</Link>}
              </small>
            )}
            <DetailList
              items={[
                { label: "Name", value: name },
                { label: "Email", value: <a href={`mailto:${seller.email}`}>{seller.email}</a> },
                { label: "On AgriSync since", value: new Date(seller.memberSince).toLocaleDateString() },
                {
                  label: "Requests to you",
                  value: (
                    <span>
                      {seller.requests.total}
                      <small className="text-color-secondary">
                        {" "}
                        ({seller.requests.pending} awaiting review · {seller.requests.accepted} accepted · {seller.requests.rejected} rejected)
                      </small>
                    </span>
                  ),
                },
                { label: "Delivered to you", value: `${seller.requests.delivered} order${seller.requests.delivered === 1 ? "" : "s"}` },
              ]}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}
