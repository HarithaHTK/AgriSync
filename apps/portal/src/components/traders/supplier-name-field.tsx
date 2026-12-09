"use client";

import Link from "next/link";
import { AutoComplete } from "primereact/autocomplete";
import { useState } from "react";
import type { Trader } from "@/lib/types";
import { TraderOption, useTradersHref } from "./trader-option";

/** The trader with this name (case-insensitive), if it's one of yours. */
export const traderNamed = (traders: Trader[], name: string) => traders.find((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase()) ?? null;

/**
 * Who it comes from: type a name or pick one of your traders (listed first, with their details), or a name used
 * before. Any name is allowed; one of your traders is marked "From your traders". Used by Add supply and Add stock.
 */
export function SupplierNameField({
  id,
  label = "Supplier",
  traders,
  supplierNames = [],
  value,
  onChange,
  placeholder = "Supplier's name",
}: {
  id: string;
  label?: string;
  traders: Trader[];
  /** Names used before that aren't traders, suggested after them. */
  supplierNames?: string[];
  value: string;
  onChange: (name: string) => void;
  placeholder?: string;
}) {
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const tradersHref = useTradersHref();
  const byName = new Map(traders.map((x) => [x.name.trim().toLowerCase(), x]));
  const listed = byName.get(value.trim().toLowerCase()) ?? null;
  const allNames = [...traders.map((x) => x.name), ...supplierNames.filter((n) => !byName.has(n.trim().toLowerCase()))];

  return (
    <div className="flex flex-column gap-2">
      <span className="flex justify-content-between align-items-center gap-2">
        <label htmlFor={id}>{label}</label>
        <Link href={tradersHref} className="text-sm no-underline">
          Manage traders
        </Link>
      </span>
      <AutoComplete
        inputId={id}
        value={value}
        suggestions={suggestions}
        completeMethod={(e) => {
          const q = e.query.trim().toLowerCase();
          setSuggestions(allNames.filter((n) => n.toLowerCase().includes(q)));
        }}
        itemTemplate={(n: string) => {
          const x = byName.get(n.trim().toLowerCase());
          return x ? (
            <TraderOption trader={x} />
          ) : (
            <span className="flex flex-column">
              <span>{n}</span>
              <small className="text-color-secondary">Used before · not in your traders</small>
            </span>
          );
        }}
        onChange={(e) => onChange(typeof e.value === "string" ? e.value : "")}
        dropdown={allNames.length > 0}
        maxLength={100}
        placeholder={placeholder}
        inputClassName="w-full"
        className="w-full"
      />
      {value.trim() && (
        <small className="text-color-secondary">
          {listed ? (
            <>
              <i className="pi pi-check-circle text-green-500 mr-1" />
              From your traders{listed.phone ? ` · ${listed.phone}` : ""}
            </>
          ) : (
            <>Not in your traders. You can add them on the Traders page.</>
          )}
        </small>
      )}
    </div>
  );
}
