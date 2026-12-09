"use client";

import { usePathname } from "next/navigation";
import type { Trader } from "@/lib/types";

/** One trader in a picker list: name, on-AgriSync / placeholder mark, and phone · location. Shared by every trader picker. */
export function TraderOption({ trader: t }: { trader: Pick<Trader, "name" | "phone" | "location" | "userId" | "placeholderId"> }) {
  return (
    <span className="flex flex-column">
      <span className="flex align-items-center gap-2">
        {t.name}
        {t.userId && <i className="pi pi-verified text-primary text-sm" title="On AgriSync" />}
        {t.placeholderId && <i className="pi pi-user text-color-secondary text-sm" title="Not on AgriSync yet" />}
      </span>
      {(t.phone || t.location) && <small className="text-color-secondary">{[t.phone, t.location].filter(Boolean).join(" · ")}</small>}
    </span>
  );
}

/** The Traders page in whichever portal this is. */
export function useTradersHref(): string {
  return `/${usePathname().split("/")[1] || "dashboard"}/traders`;
}
