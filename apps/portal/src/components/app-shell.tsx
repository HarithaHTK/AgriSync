"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Menu } from "primereact/menu";
import type { MenuItem } from "primereact/menuitem";
import { Sidebar } from "primereact/sidebar";
import { Tag } from "primereact/tag";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LOGO_FULL, LOGO_MARK, type NavItem, type NavSection } from "@/lib/nav";
import { fullName, ROLE_LABELS, type User } from "@/lib/types";

const COLLAPSED_KEY = "agrisync.nav.collapsed";

/**
 * Signed-in layout (dashboard design in images/): a sidebar the same color as the page with a right
 * border, grouped menu, and a collapse button on its edge; a borderless top bar with the avatar menu.
 * On md+ the sidebar is docked and can collapse to icons (remembered per browser); on small screens
 * it slides in over the page.
 */
export function AppShell({
  title,
  user,
  sections,
  children,
}: {
  title: string;
  user: User;
  sections: NavSection[];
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

  const isActive = (item: NavItem) => pathname === item.href;

  return (
    <div className="flex min-h-screen">
      <aside
        className={`app-nav hidden md:flex flex-column ${collapsed ? "app-nav-collapsed" : ""}`}
        aria-label={`${title} navigation`}
      >
        <NavLogo collapsed={collapsed} />
        <button
          type="button"
          className="app-nav-toggle"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand menu" : "Collapse menu"}
        >
          <i className={`pi ${collapsed ? "pi-angle-double-right" : "pi-angle-double-left"}`} aria-hidden />
        </button>
        <NavMenu sections={sections} collapsed={collapsed} isActive={isActive} />
      </aside>

      <Sidebar
        visible={mobileOpen}
        onHide={() => setMobileOpen(false)}
        className="md:hidden"
        style={{ width: "17rem" }}
        showCloseIcon={false}
        pt={{ content: { className: "p-0 flex flex-column" }, header: { className: "hidden" } }}
      >
        <NavLogo collapsed={false} />
        <NavMenu sections={sections} collapsed={false} isActive={isActive} />
      </Sidebar>

      <div className="flex-1 flex flex-column min-w-0">
        <header className="app-topbar flex align-items-center gap-2 px-3 md:px-5">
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
          <div className="ml-auto">
            <UserMenu user={user} />
          </div>
        </header>
        <main className="w-full">{children}</main>
      </div>
    </div>
  );
}

function NavLogo({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={`app-nav-logo-row flex align-items-center ${collapsed ? "justify-content-center" : "px-4"}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logos have no fixed size; height-bound */}
      <img
        src={collapsed ? LOGO_MARK : LOGO_FULL}
        alt="AgriSync"
        className="app-nav-logo"
        style={{ height: collapsed ? 36 : 44 }}
      />
    </div>
  );
}

function NavMenu({
  sections,
  collapsed,
  isActive,
}: {
  sections: NavSection[];
  collapsed: boolean;
  isActive: (item: NavItem) => boolean;
}) {
  return (
    <nav className="flex-1 overflow-y-auto px-3 pb-4">
      {sections.map((section) => (
        <div key={section.label} className="mt-4">
          {collapsed ? (
            <div className="app-nav-section-rule" aria-hidden />
          ) : (
            <div className="app-nav-section">{section.label}</div>
          )}
          <ul className="list-none m-0 p-0 flex flex-column gap-1">
            {section.items.map((item) => {
              const on = isActive(item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={on ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`app-nav-link p-ripple flex align-items-center gap-3 no-underline ${
                      collapsed ? "justify-content-center" : ""
                    } ${on ? "app-nav-link-active" : ""}`}
                  >
                    <i className={`${item.icon} app-nav-icon`} aria-hidden />
                    {!collapsed && <span>{item.label}</span>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Avatar (green ring, as in the design) opening a menu with the user's details and Sign out. */
function UserMenu({ user }: { user: User }) {
  const router = useRouter();
  const menu = useRef<Menu>(null);
  const [busy, setBusy] = useState(false);

  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();
  const items: MenuItem[] = [
    {
      template: () => (
        <div className="flex align-items-center gap-3 px-3 py-3">
          <Avatar label={initials} shape="circle" className="app-avatar flex-shrink-0" />
          <div className="flex flex-column min-w-0 gap-1">
            <span className="font-semibold white-space-nowrap overflow-hidden text-overflow-ellipsis">
              {fullName(user)}
            </span>
            <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">
              {user.email}
            </small>
            <Tag value={ROLE_LABELS[user.role]} severity="info" className="align-self-start" />
          </div>
        </div>
      ),
    },
    { separator: true },
    { label: busy ? "Signing out…" : "Sign out", icon: "pi pi-sign-out", disabled: busy, command: signOut },
  ];

  return (
    <>
      <Menu model={items} popup ref={menu} popupAlignment="right" className="app-user-menu" />
      <button
        type="button"
        className="app-avatar-button"
        onClick={(e) => menu.current?.toggle(e)}
        aria-label={`Account menu for ${fullName(user)}`}
        aria-haspopup="menu"
      >
        <Avatar label={initials} shape="circle" className="app-avatar" />
      </button>
    </>
  );
}
