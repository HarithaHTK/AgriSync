"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Sidebar } from "primereact/sidebar";
import { type ReactNode, useEffect, useState } from "react";
import { LOGO_FULL, LOGO_MARK, type NavItem } from "@/lib/nav";
import { fullName, type User } from "@/lib/types";

const COLLAPSED_KEY = "agrisync.nav.collapsed";

/**
 * Signed-in layout: a side drawer menu plus the page. On md+ screens the drawer is docked and can
 * collapse to icons (remembered per browser); on small screens it slides in over the page.
 */
export function AppShell({
  title,
  user,
  items,
  children,
}: {
  title: string;
  user: User;
  items: NavItem[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {}
  }, []);

  // Close the mobile drawer after navigating.
  useEffect(() => setMobileOpen(false), [pathname]);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }

  const active = (item: NavItem) => pathname === item.href;
  const current = items.find(active);

  return (
    <div className="app-shell flex min-h-screen">
      <aside
        className={`app-nav hidden md:flex flex-column surface-card border-right-1 surface-border ${
          collapsed ? "app-nav-collapsed" : ""
        }`}
        aria-label={`${title} navigation`}
      >
        <NavContent items={items} user={user} collapsed={collapsed} isActive={active} />
        <div className="p-2 border-top-1 surface-border">
          <Button
            type="button"
            text
            severity="secondary"
            className={`w-full ${collapsed ? "justify-content-center" : ""}`}
            icon={collapsed ? "pi pi-angle-double-right" : "pi pi-angle-double-left"}
            label={collapsed ? undefined : "Collapse"}
            aria-label={collapsed ? "Expand menu" : "Collapse menu"}
            aria-expanded={!collapsed}
            onClick={toggleCollapsed}
          />
        </div>
      </aside>

      <Sidebar
        visible={mobileOpen}
        onHide={() => setMobileOpen(false)}
        className="md:hidden"
        style={{ width: "17rem" }}
        showCloseIcon={false}
        pt={{ content: { className: "p-0 flex flex-column" }, header: { className: "hidden" } }}
      >
        <NavContent items={items} user={user} collapsed={false} isActive={active} />
      </Sidebar>

      <div className="flex-1 flex flex-column min-w-0">
        <header className="flex align-items-center gap-2 px-3 py-2 surface-card border-bottom-1 surface-border">
          <Button
            type="button"
            icon="pi pi-bars"
            text
            rounded
            severity="secondary"
            className="md:hidden"
            aria-label="Open menu"
            onClick={() => setMobileOpen(true)}
          />
          <span className="font-semibold text-lg">{current?.label ?? title}</span>
          <span className="ml-auto text-color-secondary text-sm hidden sm:inline">{title}</span>
        </header>
        <main className="w-full">{children}</main>
      </div>
    </div>
  );
}

function NavContent({
  items,
  user,
  collapsed,
  isActive,
}: {
  items: NavItem[];
  user: User;
  collapsed: boolean;
  isActive: (item: NavItem) => boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();

  return (
    <>
      <div className="flex align-items-center justify-content-center px-3 py-3 border-bottom-1 surface-border">
        {/* The emblem reads fine on dark surfaces; only the full logo needs the dark-mode badge. */}
        <span className={collapsed ? "inline-flex" : "brand-logo-badge"}>
          {/* eslint-disable-next-line @next/next/no-img-element -- logos have no fixed size; height-bound */}
          <img
            src={collapsed ? LOGO_MARK : LOGO_FULL}
            alt="AgriSync"
            className="app-nav-logo"
            style={{ height: collapsed ? 40 : 52 }}
          />
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto p-2">
        <ul className="list-none m-0 p-0 flex flex-column gap-1">
          {items.map((item) => {
            const on = isActive(item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={on ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`app-nav-link p-ripple flex align-items-center gap-3 px-3 py-2 border-round no-underline ${
                    collapsed ? "justify-content-center" : ""
                  } ${on ? "app-nav-link-active" : ""}`}
                >
                  <i className={`${item.icon} text-lg`} aria-hidden />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={`p-2 border-top-1 surface-border flex flex-column gap-2 ${collapsed ? "align-items-center" : ""}`}>
        <div className={`flex align-items-center gap-2 px-2 ${collapsed ? "justify-content-center" : ""}`}>
          <Avatar label={initials} shape="circle" className="flex-shrink-0" title={collapsed ? fullName(user) : undefined} />
          {!collapsed && (
            <div className="flex flex-column min-w-0">
              <span className="font-medium white-space-nowrap overflow-hidden text-overflow-ellipsis">{fullName(user)}</span>
              <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">
                {user.email}
              </small>
            </div>
          )}
        </div>
        <Button
          type="button"
          icon="pi pi-sign-out"
          label={collapsed ? undefined : busy ? "Signing out…" : "Sign out"}
          aria-label="Sign out"
          tooltip={collapsed ? "Sign out" : undefined}
          tooltipOptions={{ position: "right" }}
          outlined
          size="small"
          className={collapsed ? "" : "w-full"}
          loading={busy}
          onClick={signOut}
        />
      </div>
    </>
  );
}
