"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { ProgressSpinner } from "primereact/progressspinner";
import { Tag } from "primereact/tag";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { TraderDetails } from "@/lib/types";
import { DetailList } from "../detail-list";
import { FormErrors } from "../form-errors";

const ROLE: Record<string, string> = { BUYER: "Buyer", SELLER: "Seller", SUPPLIER: "Supplier" };

/** An AgriSync trader's basic details and your requests with them, with Add to / Remove from my traders. */
export function TraderDetailsDialog({ userId, onClose }: { userId: string; onClose: () => void }) {
  const router = useRouter();
  const portal = `/${usePathname().split("/")[1] || "dashboard"}`;
  const [seller, setSeller] = useState<TraderDetails | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    apiRequest<TraderDetails>("GET", `/api/traders/users/${userId}`).then((r) => {
      if (!live) return;
      if (r.ok) setSeller(r.data);
      else setErrors(r.errors);
    });
    return () => {
      live = false;
    };
  }, [userId]);

  async function add() {
    if (!seller) return;
    setBusy(true);
    setErrors([]);
    const r = await apiRequest<{ contactId: string }>("POST", "/api/traders/from-user", { userId: seller.id });
    setBusy(false);
    if (!r.ok) return setErrors(r.errors);
    setSeller({ ...seller, contactId: r.data.contactId });
    setNotice(`Added ${seller.firstName} to your traders.`);
    router.refresh();
  }

  async function remove() {
    if (!seller?.contactId) return;
    setBusy(true);
    setErrors([]);
    const r = await apiRequest("DELETE", `/api/traders/${seller.contactId}`);
    setBusy(false);
    setConfirmRemove(false);
    if (!r.ok) return setErrors(r.errors);
    setSeller({ ...seller, contactId: null });
    setNotice(`Removed ${seller.firstName} from your traders.`);
    router.refresh();
  }

  const name = seller ? `${seller.firstName} ${seller.lastName}`.trim() : "Trader";
  const inList = !!seller?.contactId;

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
          {inList && <Tag value="In your traders" icon="pi pi-check" severity="success" />}
        </span>
      }
      onHide={() => !busy && onClose()}
      footer={
        seller && (
          <div className="flex justify-content-between align-items-center gap-2 flex-wrap">
            {inList ? (
              confirmRemove ? (
                <span className="flex align-items-center gap-2">
                  <span className="text-sm">Remove from your traders?</span>
                  <Button type="button" label="Keep" size="small" severity="secondary" outlined onClick={() => setConfirmRemove(false)} disabled={busy} />
                  <Button type="button" label="Remove" size="small" severity="danger" onClick={remove} loading={busy} />
                </span>
              ) : (
                <Button type="button" label="Remove from my traders" icon="pi pi-user-minus" severity="danger" text onClick={() => setConfirmRemove(true)} disabled={busy} />
              )
            ) : (
              <Button type="button" label="Add to my traders" icon="pi pi-user-plus" onClick={add} loading={busy} />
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
                {notice} {inList && <Link href={`${portal}/traders`}>View traders</Link>}
              </small>
            )}
            <DetailList
              items={[
                { label: "Name", value: name },
                { label: "Email", value: <a href={`mailto:${seller.email}`}>{seller.email}</a> },
                {
                  label: "On AgriSync",
                  value: seller.memberSince ? `${ROLE[seller.role!] ?? "Member"} since ${new Date(seller.memberSince).toLocaleDateString()}` : "Not yet",
                },
                {
                  label: "Requests between you",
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
                { label: "Orders delivered", value: `${seller.requests.delivered} order${seller.requests.delivered === 1 ? "" : "s"}` },
              ]}
            />
          </>
        )}
      </div>
    </Dialog>
  );
}
