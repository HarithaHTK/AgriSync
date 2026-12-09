"use client";

import { AutoComplete } from "primereact/autocomplete";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { type FormEvent, useState } from "react";
import { apiRequest } from "@/lib/api";
import type { Trader, TraderMatch } from "@/lib/types";
import { FormErrors } from "../form-errors";

const ROLE_LABELS = { BUYER: "buyer", SELLER: "seller", SUPPLIER: "supplier" } as const;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "On AgriSync as a seller" or "not on AgriSync yet" for a match. */
const describe = (m: TraderMatch) => (m.kind === "USER" ? `on AgriSync as a ${ROLE_LABELS[m.role ?? "BUYER"]}` : "a trader someone added who isn't on AgriSync yet");

function MatchTag({ m }: { m: TraderMatch }) {
  return m.kind === "USER" ? (
    <Tag value={`AgriSync ${ROLE_LABELS[m.role ?? "BUYER"]}`} icon="pi pi-verified" severity="success" rounded className="text-xs" />
  ) : (
    <Tag value="Not on AgriSync" icon="pi pi-user" severity="secondary" rounded className="text-xs" />
  );
}

type Step = "search" | "new" | "match";

/**
 * Add a trader: search AgriSync users and placeholders and add one, or add someone new by email. A new email that's
 * already someone's asks "is this the same person?": yes adds that one; no explains a new trader can't use the email.
 */
export function AddTraderDialog({ onClose, onSaved }: { onClose: () => void; onSaved: (t: Trader) => void }) {
  const [step, setStep] = useState<Step>("search");
  const [query, setQuery] = useState<string | TraderMatch>("");
  const [results, setResults] = useState<TraderMatch[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [location, setLocation] = useState("");
  const [notes, setNotes] = useState("");
  const [match, setMatch] = useState<TraderMatch | null>(null);
  /** They said the match isn't the same person. */
  const [notSame, setNotSame] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const formId = "add-trader-form";

  async function search(q: string) {
    if (q.trim().length < 2) return setResults([]);
    const r = await apiRequest<TraderMatch[]>("GET", `/api/traders/search?q=${encodeURIComponent(q.trim())}`);
    setResults(r.ok ? r.data : []);
    if (!r.ok) setErrors(r.errors);
  }

  async function link(m: TraderMatch) {
    if (m.traderId) return setErrors([`${m.name} is already in your traders.`]);
    setBusy(true);
    setErrors([]);
    const r = await apiRequest<Trader>("POST", "/api/traders/link", m.kind === "USER" ? { userId: m.id } : { placeholderId: m.id });
    setBusy(false);
    return r.ok ? onSaved(r.data) : setErrors(r.errors);
  }

  /** Who has this email already, or null. */
  async function lookup(address: string): Promise<TraderMatch | null | undefined> {
    const r = await apiRequest<{ match: TraderMatch | null }>("GET", `/api/traders/lookup?email=${encodeURIComponent(address)}`);
    if (!r.ok) {
      setErrors(r.errors);
      return undefined;
    }
    return r.data.match;
  }

  function showMatch(m: TraderMatch) {
    setMatch(m);
    setNotSame(false);
    setStep("match");
  }

  async function createNew(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const problems: string[] = [];
    if (!name.trim()) problems.push("Enter the trader's name.");
    if (!email.trim()) problems.push("Enter the trader's email.");
    else if (!EMAIL.test(email.trim())) problems.push("Enter a valid email address.");
    if (problems.length) return setErrors(problems);
    setBusy(true);
    setErrors([]);
    const address = email.trim().toLowerCase();
    const found = await lookup(address);
    if (found === undefined) return setBusy(false);
    if (found) {
      setBusy(false);
      return showMatch(found);
    }
    const r = await apiRequest<Trader>("POST", "/api/traders", { name: name.trim(), phone, email: address, location, notes });
    if (r.ok) return onSaved(r.data);
    // Someone may have taken the email in the meantime: show who.
    const raced = await lookup(address);
    setBusy(false);
    if (raced) return showMatch(raced);
    setErrors(r.errors);
  }

  const header = step === "search" ? "Add trader" : step === "new" ? "Add a trader who isn't on AgriSync" : "Is this the same person?";
  const footer =
    step === "search" ? (
      <div className="flex justify-content-end">
        <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
      </div>
    ) : step === "new" ? (
      <div className="flex justify-content-between gap-2">
        <Button type="button" label="Back to search" icon="pi pi-arrow-left" text onClick={() => (setErrors([]), setStep("search"))} disabled={busy} />
        <span className="flex gap-2">
          <Button type="button" label="Cancel" severity="secondary" outlined onClick={onClose} disabled={busy} />
          <Button type="submit" form={formId} label={busy ? "Saving…" : "Add trader"} icon="pi pi-check" loading={busy} />
        </span>
      </div>
    ) : match?.traderId ? (
      <div className="flex justify-content-end gap-2">
        <Button type="button" label="Change email" severity="secondary" outlined onClick={() => (setErrors([]), setStep("new"))} />
        <Button type="button" label="Close" onClick={onClose} />
      </div>
    ) : notSame ? (
      <div className="flex justify-content-end gap-2 flex-wrap">
        <Button type="button" label="Use a different email" severity="secondary" outlined onClick={() => (setErrors([]), setStep("new"))} disabled={busy} />
        <Button type="button" label={`Add ${match?.name}`} icon="pi pi-user-plus" onClick={() => match && link(match)} loading={busy} />
      </div>
    ) : (
      <div className="flex justify-content-end gap-2">
        <Button type="button" label="No" severity="secondary" outlined onClick={() => setNotSame(true)} disabled={busy} />
        <Button type="button" label={`Yes, add ${match?.name}`} icon="pi pi-check" onClick={() => match && link(match)} loading={busy} />
      </div>
    );

  return (
    <Dialog visible modal draggable={false} style={{ width: "36rem" }} breakpoints={{ "640px": "95vw" }} header={header} onHide={() => !busy && onClose()} footer={footer}>
      <div className="flex flex-column gap-3">
        <FormErrors errors={errors} />

        {step === "search" && (
          <>
            <div className="flex flex-column gap-2">
              <label htmlFor="trader-search">Find someone on AgriSync</label>
              <AutoComplete
                inputId="trader-search"
                value={query}
                suggestions={results}
                field="name"
                delay={300}
                minLength={2}
                completeMethod={(e) => search(e.query)}
                onChange={(e) => setQuery(e.value)}
                onSelect={(e) => link(e.value as TraderMatch)}
                itemTemplate={(m: TraderMatch) => (
                  <span className={`flex flex-column gap-1 ${m.traderId ? "opacity-60" : ""}`}>
                    <span className="flex align-items-center gap-2 flex-wrap">
                      <span className="font-medium">{m.name}</span>
                      <MatchTag m={m} />
                      {m.traderId && <small className="text-color-secondary">Already in your traders</small>}
                    </span>
                    <small className="text-color-secondary">{[m.email, m.location].filter(Boolean).join(" · ")}</small>
                  </span>
                )}
                emptyMessage="Nobody found. Add them as a new trader below."
                showEmptyMessage
                placeholder="Name or email"
                disabled={busy}
                autoFocus
                className="w-full"
                inputClassName="w-full"
              />
              <small className="text-color-secondary line-height-3">
                Buyers, sellers and suppliers on AgriSync, and traders others have added who haven&apos;t joined yet.
              </small>
            </div>
            <div className="flex align-items-center gap-2 flex-wrap">
              <span className="text-color-secondary">Not on AgriSync?</span>
              <Button
                type="button"
                label="Add a new trader"
                icon="pi pi-user-plus"
                outlined
                size="small"
                onClick={() => {
                  setErrors([]);
                  if (typeof query === "string" && query.trim()) {
                    if (EMAIL.test(query.trim())) setEmail(query.trim());
                    else setName(query.trim());
                  }
                  setStep("new");
                }}
              />
            </div>
          </>
        )}

        {step === "new" && (
          <form id={formId} className="flex flex-column gap-3" onSubmit={createNew} noValidate>
            <small className="text-color-secondary line-height-3">
              They&apos;re added as a placeholder until they join AgriSync with this email; then they&apos;re linked to their account.
              Anyone else who adds the same email gets the same trader.
            </small>
            <div className="flex flex-column gap-2">
              <label htmlFor="new-trader-name">Name</label>
              <InputText id="new-trader-name" value={name} maxLength={100} placeholder="Person or business name" onChange={(e) => setName(e.target.value)} autoFocus />
            </div>
            <div className="grid">
              <div className="col-12 sm:col-6 flex flex-column gap-2">
                <label htmlFor="new-trader-email">Email</label>
                <InputText id="new-trader-email" type="email" value={email} maxLength={254} placeholder="name@example.com" onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="col-12 sm:col-6 flex flex-column gap-2">
                <label htmlFor="new-trader-phone">Phone (optional)</label>
                <InputText id="new-trader-phone" value={phone} maxLength={30} inputMode="tel" placeholder="07X XXX XXXX" onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-column gap-2">
              <label htmlFor="new-trader-location">Location (optional)</label>
              <InputText id="new-trader-location" value={location} maxLength={100} placeholder="e.g. Dambulla" onChange={(e) => setLocation(e.target.value)} />
            </div>
            <div className="flex flex-column gap-2">
              <label htmlFor="new-trader-notes">Notes (optional)</label>
              <InputTextarea id="new-trader-notes" value={notes} rows={2} maxLength={500} autoResize onChange={(e) => setNotes(e.target.value)} />
            </div>
          </form>
        )}

        {step === "match" && match && (
          <>
            <div className="surface-ground border-round p-3 flex flex-column gap-1">
              <span className="flex align-items-center gap-2 flex-wrap">
                <span className="font-medium">{match.name}</span>
                <MatchTag m={match} />
              </span>
              <small className="text-color-secondary">{[match.email, match.location].filter(Boolean).join(" · ")}</small>
            </div>
            {match.traderId ? (
              <Message severity="info" text={`${match.name} (${match.email}) is already in your traders.`} className="w-full justify-content-start" />
            ) : notSame ? (
              <Message
                severity="warn"
                text={`You can't add a new trader with ${match.email}: it already belongs to ${match.name}, ${describe(match)}. You can add ${match.name} instead, or use a different email.`}
                className="w-full justify-content-start"
              />
            ) : (
              <p className="m-0 line-height-3">
                {match.email} belongs to <strong>{match.name}</strong>, {describe(match)}. Is this the person you want to add?
              </p>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
