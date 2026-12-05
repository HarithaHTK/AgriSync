"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabPanel, TabView } from "primereact/tabview";
import { Tag } from "primereact/tag";
import { Toast } from "primereact/toast";
import { useRef, useState } from "react";
import type { OfferRequest, Product, SellerOrder, Trader } from "@/lib/types";
import { ManualOrderDialog } from "./manual-order-dialog";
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
  traders,
  products = [],
}: {
  /** "/seller" or "/supplier". */
  basePath: "/seller" | "/supplier";
  initialTab: OrderTab;
  orders: SellerOrder[];
  placed: OfferRequest[];
  /** Sellers: their traders, for off-market orders (leave out to hide New order). */
  traders?: Trader[];
  products?: Product[];
}) {
  const router = useRouter();
  const toast = useRef<Toast>(null);
  const [adding, setAdding] = useState(false);
  const pathname = usePathname();
  const [tab, setTab] = useState<OrderTab>(initialTab);
  const openToFill = orders.filter((o) => o.status === "IN_PROGRESS" || o.status === "READY").length;

  function choose(next: OrderTab) {
    setTab(next);
    router.replace(next === "to-fill" ? pathname : `${pathname}?tab=${next}`, { scroll: false });
  }

  return (
    <>
      <Toast ref={toast} />
      <TabView activeIndex={ORDER_TABS.indexOf(tab)} onTabChange={(e) => choose(ORDER_TABS[e.index])} className="app-tabs mb-3" renderActiveOnly>
        <TabPanel header={<TabHeader icon="pi pi-arrow-up-right" label="To fill" count={openToFill} />} />
        <TabPanel header={<TabHeader icon="pi pi-arrow-down-left" label="Placed by me" count={placed.filter(isPlacedOpen).length} />} />
      </TabView>

      {tab === "to-fill" && (
        <OrdersView orders={orders} basePath={basePath} canSplit title="Orders to fill" onNewOrder={traders ? () => setAdding(true) : undefined} />
      )}
      {adding && traders && (
        <ManualOrderDialog
          traders={traders}
          products={products}
          onClose={() => setAdding(false)}
          onSaved={(o) => {
            setAdding(false);
            toast.current?.show({ severity: "success", summary: "Added", detail: `Added an order of ${o.quantity} ${o.unit} ${o.product} for ${o.buyerName}.`, life: 5000 });
            router.push(`${basePath}/orders/${o.id}`);
          }}
        />
      )}
      {tab === "placed" && <PlacedOrdersView placed={placed} orders={orders} basePath={basePath} />}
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
