"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { useState } from "react";
import { buyingRow, toFillRow } from "@/lib/trade-transfer";
import type { OfferRequest, SellerOrder } from "@/lib/types";
import { DealsTransfer } from "../trade-transfer";
import { ORDER_TABS, type OrderTab } from "./order-utils";
import { OrdersView } from "./orders-view";
import { isPlacedOpen, PlacedOrdersView } from "./placed-orders-view";

/**
 * A seller's or supplier's orders in two tabs: To fill (demands they're supplying) and Placed by me (stock they bought
 * from sellers and suppliers, for an order or their own stock). The tab is kept in `?tab=`.
 */
export function OrdersTabs({
  basePath,
  initialTab,
  orders,
  placed,
}: {
  /** "/seller" or "/supplier". */
  basePath: "/seller" | "/supplier";
  initialTab: OrderTab;
  orders: SellerOrder[];
  placed: OfferRequest[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [tab, setTab] = useState<OrderTab>(initialTab);
  const openToFill = orders.filter((o) => o.status === "IN_PROGRESS" || o.status === "READY").length;

  function choose(next: OrderTab) {
    setTab(next);
    router.replace(next === "to-fill" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <TabView activeIndex={ORDER_TABS.indexOf(tab)} onTabChange={(e) => choose(ORDER_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="To fill" count={openToFill} />} />
        <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Placed by me" count={placed.filter(isPlacedOpen).length} />} />
      </TabView>

      {tab === "to-fill" && (
        <OrdersView
          orders={orders}
          basePath={basePath}
          canSplit
          title="Orders to fill"
          extraActions={<DealsTransfer kind="orders" title="Orders to fill" rows={orders.map(toFillRow)} />}
        />
      )}
      {tab === "placed" && (
        <PlacedOrdersView
          placed={placed}
          orders={orders}
          basePath={basePath}
          extraActions={<DealsTransfer kind="orders" title="Orders placed by me" rows={placed.map(buyingRow("placed"))} />}
        />
      )}
    </>
  );
}

function TabHeader({ icon, label, count }: { icon: string; label: string; count: number }) {
  return (
    <span className="flex align-items-center gap-2">
      <i className={icon} />
      {label}
      <Tag value={String(count)} severity={count > 0 ? "info" : "secondary"} rounded />
    </span>
  );
}
