"use client";

import Link from "next/link";
import { AutoComplete } from "primereact/autocomplete";
import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { useState } from "react";
import { CONSUMPTION_UNITS, type Product, type Trader } from "@/lib/types";
import { AddTraderDialog } from "../traders/add-trader-dialog";
import { TraderOption, useTradersHref } from "../traders/trader-option";

/**
 * Pick one of your traders, or add a new one without leaving the form. Looks and works like the supplier field on
 * Supply & demand → Add supply: type to search (or open the list), each row with the trader's details.
 */
export function TraderSelect({
  id,
  label,
  traders: initial,
  value,
  onChange,
  placeholder = "Trader's name",
}: {
  id: string;
  label: string;
  traders: Trader[];
  value: string | null;
  onChange: (traderId: string | null) => void;
  placeholder?: string;
}) {
  const [traders, setTraders] = useState(initial);
  const [adding, setAdding] = useState(false);
  const tradersHref = useTradersHref();
  const sorted = [...traders].sort((a, b) => a.name.localeCompare(b.name));
  const chosen = traders.find((t) => t.id === value) ?? null;
  const [text, setText] = useState(chosen?.name ?? "");
  const [suggestions, setSuggestions] = useState<Trader[]>([]);

  /** Typing a name picks the trader with exactly that name (case-insensitive), else clears the choice. */
  function type(name: string) {
    setText(name);
    const match = traders.find((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase());
    onChange(match?.id ?? null);
  }

  return (
    <div className="flex flex-column gap-2">
      <span className="flex justify-content-between align-items-center gap-2">
        <label htmlFor={id}>{label}</label>
        <Link href={tradersHref} className="text-sm no-underline">
          Manage traders
        </Link>
      </span>
      <div className="flex gap-2">
        <AutoComplete
          inputId={id}
          value={text}
          suggestions={suggestions}
          field="name"
          completeMethod={(e) => {
            const q = e.query.trim().toLowerCase();
            setSuggestions(sorted.filter((t) => [t.name, t.phone ?? "", t.email ?? ""].some((v) => v.toLowerCase().includes(q))));
          }}
          itemTemplate={(t: Trader) => <TraderOption trader={t} />}
          onChange={(e) => {
            if (typeof e.value === "string") type(e.value);
          }}
          onSelect={(e) => {
            const t = e.value as Trader;
            setText(t.name);
            onChange(t.id);
          }}
          dropdown={traders.length > 0}
          maxLength={100}
          placeholder={placeholder}
          className="flex-1 min-w-0"
          inputClassName="w-full"
        />
        <Button type="button" icon="pi pi-user-plus" outlined aria-label="Add a new trader" tooltip="Add a new trader" tooltipOptions={{ position: "top" }} onClick={() => setAdding(true)} />
      </div>
      {text.trim() && (
        <small className="text-color-secondary">
          {chosen ? (
            <>
              <i className="pi pi-check-circle text-green-500 mr-1" />
              From your traders{chosen.phone ? ` · ${chosen.phone}` : ""}
            </>
          ) : (
            <>Not in your traders. Add them with the + button.</>
          )}
        </small>
      )}
      {adding && (
        <AddTraderDialog
          onClose={() => setAdding(false)}
          onSaved={(t) => {
            setTraders((list) => [...list.filter((x) => x.id !== t.id), t]);
            setText(t.name);
            onChange(t.id);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}

/** Product name: pick one of your products (which also sets the unit) or type any name. */
export function ProductInput({
  id,
  products,
  value,
  onChange,
  onUnit,
}: {
  id: string;
  products: Product[];
  value: string;
  onChange: (name: string) => void;
  /** Called with the product's unit when one of your products is picked. */
  onUnit: (unit: string) => void;
}) {
  const options = products.map((p) => ({ label: p.name, value: p.name, unit: p.unit }));
  return (
    <Dropdown
      inputId={id}
      value={value}
      options={options}
      editable
      filter={false}
      placeholder="e.g. Tomatoes"
      maxLength={100}
      onChange={(e) => {
        const name = typeof e.value === "string" ? e.value : "";
        onChange(name);
        const match = options.find((o) => o.value === name);
        if (match && (CONSUMPTION_UNITS as readonly string[]).includes(match.unit)) onUnit(match.unit);
      }}
      className="w-full"
    />
  );
}

export const UNIT_OPTIONS = CONSUMPTION_UNITS.map((u) => ({ label: u, value: u }));
