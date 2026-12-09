"use client";

import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { useState } from "react";
import { CONSUMPTION_UNITS, type Product, type Trader } from "@/lib/types";
import { AddTraderDialog } from "../traders/add-trader-dialog";

/** Pick one of your traders, or add a new one without leaving the form. */
export function TraderSelect({
  id,
  traders: initial,
  value,
  onChange,
  placeholder = "Choose a trader",
}: {
  id: string;
  traders: Trader[];
  value: string | null;
  onChange: (traderId: string) => void;
  placeholder?: string;
}) {
  const [traders, setTraders] = useState(initial);
  const [adding, setAdding] = useState(false);
  const options = [...traders].sort((a, b) => a.name.localeCompare(b.name)).map((t) => ({ label: t.name, value: t.id, phone: t.phone }));
  return (
    <div className="flex gap-2">
      <Dropdown
        inputId={id}
        value={value}
        options={options}
        onChange={(e) => onChange(e.value as string)}
        filter
        placeholder={placeholder}
        emptyMessage="No traders yet. Add one."
        className="flex-1 min-w-0"
        itemTemplate={(o: (typeof options)[number]) => (
          <span className="flex flex-column">
            <span>{o.label}</span>
            {o.phone && <small className="text-color-secondary">{o.phone}</small>}
          </span>
        )}
      />
      <Button type="button" icon="pi pi-user-plus" outlined aria-label="Add a new trader" tooltip="Add a new trader" tooltipOptions={{ position: "top" }} onClick={() => setAdding(true)} />
      {adding && (
        <AddTraderDialog
          onClose={() => setAdding(false)}
          onSaved={(t) => {
            setTraders((list) => [...list.filter((x) => x.id !== t.id), t]);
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
