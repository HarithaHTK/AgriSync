"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Avatar } from "primereact/avatar";
import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { InputSwitch } from "primereact/inputswitch";
import { Menu } from "primereact/menu";
import { OverlayPanel } from "primereact/overlaypanel";
import { Sidebar } from "primereact/sidebar";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { AssistantWidget } from "@/components/assistant/assistant-widget";
import { apiRequest } from "@/lib/api";
import { aiLanguageChanged, briefsChanged, resetAssistant } from "@/lib/assistant";
import { LOGO_FULL, LOGO_MARK, type NavItem, type NavSection, LOCATIONS_HREF, MCP_HREF, PROFILE_HREF } from "@/lib/nav";
import { useTheme } from "@/lib/theme";
import { AI_LANGUAGES, type AiLanguage, fullName, ROLE_LABELS, type User } from "@/lib/types";

const COLLAPSED_KEY = "agrisync.nav.collapsed";

/**
 * Signed-in layout (dashboard design in images/): a sidebar the same color as the page with a right
 * border, grouped menu, and a collapse button on its edge; a top bar with quick links and the avatar menu that stays
 * at the top while the page scrolls (a hairline border appears once content scrolls under it).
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

  // The top bar is sticky; show its bottom border once the page has scrolled under it.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 0);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  function toggleCollapsed() {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }

  // Section pages (e.g. /seller/orders) stay active on their detail pages; portal roots match exactly.
  const isActive = (item: NavItem) =>
    pathname === item.href || (item.href.split("/").length > 2 && pathname.startsWith(`${item.href}/`));
  // The open page's name for the assistant's header, e.g. "Orders" or "Market insights" (vs the Market itself).
  const pageLabel = sections
    .flatMap((s) => s.items.map((item) => ({ item, insights: s.label === "Insights" })))
    .filter(({ item }) => isActive(item))
    .map(({ item, insights }) => (insights ? `${item.label} insights` : item.label))[0];

  return (
    <div className="flex min-h-screen">
      <aside
        className={`app-nav hidden md:flex flex-column ${collapsed ? "app-nav-collapsed" : ""}`}
        aria-label={`${title} navigation`}
      >
        {/* The toggle is positioned against this header: beside the logo when expanded, below the mark when collapsed. */}
        <div className="app-nav-head">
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
        </div>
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
        <header className={`app-topbar flex align-items-center gap-2 px-3 md:px-5 ${scrolled ? "app-topbar-scrolled" : ""}`}>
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
          <QuickNav sections={sections} isActive={isActive} />
          <div className="ml-auto">
            <UserMenu user={user} />
          </div>
        </header>
        <main className="w-full">{children}</main>
      </div>
      {/* The AI chat page is a full chat already: no floating one on top of it. */}
      {!isChatPage(pathname) && <AssistantWidget user={user} pageLabel={pageLabel} />}
    </div>
  );
}

const isChatPage = (path: string) => /^\/[^/]+\/chat(\/|$)/.test(path);

function NavLogo({ collapsed }: { collapsed: boolean }) {
  return (
    <div className={`app-nav-logo-row ${collapsed ? "app-nav-logo-row-collapsed" : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- logos have no fixed size; width-bound */}
      <img
        src={collapsed ? LOGO_MARK : LOGO_FULL}
        alt="AgriSync"
        className={`app-nav-logo ${collapsed ? "app-nav-logo-mark" : "app-nav-logo-full"}`}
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
      {sections.filter((section) => !section.topBarOnly).map((section) => (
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

/**
 * Quick links on the left of the top bar: Dashboard, Market, My stocks, My produce (suppliers), AI chat and Insights (a menu of the insight pages), taken from the portal's
 * own nav sections, so a portal without a section simply doesn't get that link. Icons only on small screens.
 */
function QuickNav({ sections, isActive }: { sections: NavSection[]; isActive: (item: NavItem) => boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const menu = useRef<Menu>(null);
  const [open, setOpen] = useState(false);
  const section = (label: string) => sections.find((s) => s.label === label)?.items ?? [];
  const dashboard = section("Main").find((i) => i.label === "Dashboard");
  const market = section("Marketplace")[0];
  const insights = section("Insights");
  const chat = section("Assistant")[0];
  const stocks = section("Selling").find((i) => i.label === "My stocks");
  // Only the supplier portal has My produce.
  const produce = section("Selling").find((i) => i.label === "My produce");
  if (!dashboard && !market && !stocks && !produce && !chat && !insights.length) return null;

  const onInsights = insights.some((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  const link = (item: NavItem, label: string) => {
    const on = isActive(item);
    return (
      <Link
        href={item.href}
        className={`app-quicknav-link ${on ? "app-quicknav-active" : ""}`}
        aria-current={on ? "page" : undefined}
        aria-label={label}
        title={label}
      >
        <i className={item.icon} aria-hidden />
        <span className="hidden sm:inline">{label}</span>
      </Link>
    );
  };

  return (
    <nav className="flex align-items-center gap-1" aria-label="Quick links">
      {dashboard && link(dashboard, "Dashboard")}
      {market && link(market, "Market")}
      {stocks && link(stocks, "My stocks")}
      {produce && link(produce, "My produce")}
      {chat && link(chat, "AI chat")}
      {insights.length > 0 && (
        <>
          <button
            type="button"
            className={`app-quicknav-link ${onInsights ? "app-quicknav-active" : ""}`}
            onClick={(e) => menu.current?.toggle(e)}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-label="Insights"
            title="Insights"
          >
            <i className="pi pi-chart-line" aria-hidden />
            <span className="hidden sm:inline">Insights</span>
            <i className="pi pi-chevron-down text-xs" aria-hidden />
          </button>
          <Menu
            ref={menu}
            popup
            popupAlignment="left"
            onShow={() => setOpen(true)}
            onHide={() => setOpen(false)}
            model={insights.map((i) => ({
              label: i.label,
              icon: i.icon,
              className: pathname === i.href || pathname.startsWith(`${i.href}/`) ? "app-quicknav-menu-active" : undefined,
              command: () => router.push(i.href),
            }))}
          />
        </>
      )}
    </nav>
  );
}

/**
 * Avatar (green ring) opening the profile panel from the design: user header with role badge,
 * Profile and Locations links, the AI briefs switch and AI language picker (saved on the account), Dark Mode switch,
 * and Logout.
 */
function UserMenu({ user }: { user: User }) {
  const router = useRouter();
  const panel = useRef<OverlayPanel>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [theme, setTheme] = useTheme();
  const [aiBriefs, setAiBriefs] = useState(user.aiBriefs);
  const [savingBriefs, setSavingBriefs] = useState(false);
  const [aiLanguage, setAiLanguage] = useState<AiLanguage>(user.aiLanguage ?? "EN");
  const [savingLanguage, setSavingLanguage] = useState(false);

  // Flips at once; flips back if saving fails.
  async function toggleBriefs(on: boolean) {
    setAiBriefs(on);
    setSavingBriefs(true);
    const res = await apiRequest("PATCH", "/api/auth/me", { aiBriefs: on });
    setSavingBriefs(false);
    if (!res.ok) {
      setAiBriefs(!on);
      return;
    }
    briefsChanged(on);
    router.refresh();
  }

  // The language every AI answer (assistant, AI chat, briefs) comes in. Changes at once; changes back if saving fails.
  async function changeLanguage(next: AiLanguage) {
    const before = aiLanguage;
    if (next === before) return;
    setAiLanguage(next);
    setSavingLanguage(true);
    const res = await apiRequest("PATCH", "/api/auth/me", { aiLanguage: next });
    setSavingLanguage(false);
    if (!res.ok) {
      setAiLanguage(before);
      return;
    }
    aiLanguageChanged();
    router.refresh();
  }

  async function signOut() {
    setBusy(true);
    resetAssistant();
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const initials = `${user.firstName[0] ?? ""}${user.lastName[0] ?? ""}`.toUpperCase();

  return (
    <>
      <button
        type="button"
        className="app-avatar-button"
        onClick={(e) => panel.current?.toggle(e)}
        aria-label={`Account menu for ${fullName(user)}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Avatar label={initials} shape="circle" className="app-avatar" />
      </button>

      <OverlayPanel
        ref={panel}
        className="app-user-panel"
        onShow={() => setOpen(true)}
        onHide={() => setOpen(false)}
        aria-label="Account"
      >
        <div className="app-user-panel-header flex align-items-center gap-3">
          <Avatar label={initials} shape="circle" className="app-avatar flex-shrink-0" />
          <div className="flex flex-column min-w-0 flex-1">
            <span className="font-semibold white-space-nowrap overflow-hidden text-overflow-ellipsis">
              {fullName(user)}
            </span>
            <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">
              {user.email}
            </small>
          </div>
          <span className="app-role-badge">{ROLE_LABELS[user.role]}</span>
        </div>

        <Link
          href={PROFILE_HREF[user.role]}
          className="app-user-panel-row app-user-panel-link flex align-items-center gap-3 no-underline"
          onClick={() => panel.current?.hide()}
        >
          <i className="pi pi-user text-color-secondary" aria-hidden />
          <span className="flex-1">Profile</span>
          <i className="pi pi-angle-right text-color-secondary" aria-hidden />
        </Link>
        <Link
          href={LOCATIONS_HREF[user.role]}
          className="app-user-panel-row app-user-panel-link flex align-items-center gap-3 no-underline"
          onClick={() => panel.current?.hide()}
        >
          <i className="pi pi-map-marker text-color-secondary" aria-hidden />
          <span className="flex-1">Locations</span>
          <i className="pi pi-angle-right text-color-secondary" aria-hidden />
        </Link>
        {user.role !== "ADMIN" && (
          <Link
            href={MCP_HREF[user.role]}
            className="app-user-panel-row app-user-panel-link flex align-items-center gap-3 no-underline"
            onClick={() => panel.current?.hide()}
          >
            <i className="pi pi-sparkles text-color-secondary" aria-hidden />
            <span className="flex-1">MCP server</span>
            <i className="pi pi-angle-right text-color-secondary" aria-hidden />
          </Link>
        )}

        {user.role !== "ADMIN" && (
          <div className="app-user-panel-row flex align-items-center gap-3">
            <i className="pi pi-sparkles text-color-secondary" aria-hidden />
            <label htmlFor="ai-briefs" className="flex-1 cursor-pointer">
              AI briefs
            </label>
            <InputSwitch
              inputId="ai-briefs"
              checked={aiBriefs}
              disabled={savingBriefs}
              onChange={(e) => void toggleBriefs(Boolean(e.value))}
            />
          </div>
        )}

        <div className="app-user-panel-row flex align-items-center gap-3">
          <i className="pi pi-language text-color-secondary" aria-hidden />
          <label htmlFor="ai-language" id="ai-language-label" className="flex-1">
            AI language
          </label>
          <Dropdown
            inputId="ai-language"
            aria-labelledby="ai-language-label"
            className="app-ai-language"
            value={aiLanguage}
            options={AI_LANGUAGES}
            optionLabel="label"
            optionValue="value"
            // Inside the panel, so picking an option isn't a click outside it (which would close the menu).
            appendTo="self"
            disabled={savingLanguage}
            onChange={(e) => void changeLanguage(e.value as AiLanguage)}
            title="The language AI answers come in, whatever language you write in"
          />
        </div>

        <div className="app-user-panel-row flex align-items-center gap-3">
          <i className="pi pi-moon text-color-secondary" aria-hidden />
          <label htmlFor="dark-mode" className="flex-1 cursor-pointer">
            Dark Mode
          </label>
          <InputSwitch
            inputId="dark-mode"
            checked={theme === "dark"}
            onChange={(e) => setTheme(e.value ? "dark" : "light")}
          />
        </div>

        <div className="app-user-panel-footer">
          <Button
            type="button"
            label={busy ? "Logging out…" : "Logout"}
            outlined
            severity="secondary"
            className="w-full app-logout"
            loading={busy}
            onClick={signOut}
          />
        </div>
      </OverlayPanel>
    </>
  );
}
