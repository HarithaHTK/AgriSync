"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { type ReactNode, useState } from "react";
import { MY_PRODUCE_TABS, type MyProduceTab } from "./plan-utils";

/** My produce as two tabs side by side: the supplier's crops and their land. The tab is kept in `?tab=`. */
export function MyProduceTabs({
  initialTab,
  growing,
  landRequests,
  crops,
  land,
}: {
  initialTab: MyProduceTab;
  /** Crops in the field now. */
  growing: number;
  /** Requests for the supplier's land awaiting an answer. */
  landRequests: number;
  crops: ReactNode;
  land: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<MyProduceTab>(initialTab);

  function choose(next: MyProduceTab) {
    setTab(next);
    router.replace(next === "crops" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <TabView activeIndex={MY_PRODUCE_TABS.indexOf(tab)} onTabChange={(e) => choose(MY_PRODUCE_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel
          header={
            <span className="flex align-items-center gap-2">
              <i className="pi pi-sun" />
              Crops
              <Tag value={String(growing)} severity={growing > 0 ? "success" : "secondary"} rounded />
            </span>
          }
        />
        <TabPanel
          header={
            <span className="flex align-items-center gap-2">
              <i className="pi pi-map" />
              Land
              {landRequests > 0 && <Tag value={String(landRequests)} severity="warning" rounded title="Requests awaiting you" />}
            </span>
          }
        />
      </TabView>
      {tab === "crops" ? crops : land}
    </>
  );
}
