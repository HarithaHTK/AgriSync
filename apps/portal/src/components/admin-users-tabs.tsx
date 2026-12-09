"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { TabPanel, TabView } from "primereact/tabview";
import type { AdminPlaceholder, AdminUser } from "@/lib/types";
import { PlaceholdersTable } from "./placeholders-table";
import { UsersTable } from "./users-table";

const TABS = ["users", "placeholders"] as const;

/** All users and placeholder traders, as tabs. `?tab=placeholders` opens the second one (the dashboard links to it). */
export function AdminUsersTabs({
  users,
  placeholders,
  currentUserId,
  tab,
}: {
  users: AdminUser[];
  placeholders: AdminPlaceholder[];
  currentUserId: string;
  /** The `?tab=` the page was opened with. */
  tab?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState(Math.max(0, TABS.indexOf(tab as (typeof TABS)[number])));

  return (
    <TabView
      activeIndex={active}
      onTabChange={(e) => {
        setActive(e.index);
        router.replace(e.index ? `${pathname}?tab=${TABS[e.index]}` : pathname, { scroll: false });
      }}
      panelContainerClassName="p-0"
    >
      <TabPanel header={`Users (${users.length})`}>
        <UsersTable users={users} currentUserId={currentUserId} />
      </TabPanel>
      <TabPanel header={`Placeholders (${placeholders.length})`}>
        <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
          People users added as traders who aren&apos;t on AgriSync yet. Invite them: when they accept, every trader pointing at them
          links to their new account.
        </p>
        <PlaceholdersTable placeholders={placeholders} />
      </TabPanel>
    </TabView>
  );
}
