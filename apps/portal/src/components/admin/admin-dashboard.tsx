"use client";

import Link from "next/link";
import { Chart } from "primereact/chart";
import { Message } from "primereact/message";
import { Tag } from "primereact/tag";
import { useChartTheme } from "@/components/charts/use-chart-theme";
import { ChartCard, DashboardSection, StatTile } from "@/components/dashboard/chart-card";
import { SectionCard } from "@/components/section-card";
import { useHealth } from "@/lib/use-health";
import { type AdminDashboard, type EffectiveAi, ROLE_LABELS, type Role } from "@/lib/types";

const ROLES: Role[] = ["BUYER", "SELLER", "SUPPLIER", "ADMIN"];
const ORDER_STATUSES = [
  { key: "IN_PROGRESS", label: "In progress" },
  { key: "READY", label: "Ready" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "CANCELLED", label: "Cancelled" },
] as const;

/** The AI features as the dashboard and Manage AI page name them. */
export const AI_FEATURE_LIST = [
  { key: "assistant", label: "AI assistant", icon: "pi pi-comment", gemini: true },
  { key: "chat", label: "AI chat", icon: "pi pi-comments", gemini: true },
  { key: "briefs", label: "AI briefs", icon: "pi pi-file-edit", gemini: true },
  { key: "mcp", label: "MCP server", icon: "pi pi-server", gemini: false },
] as const;

const n = (v: number) => v.toLocaleString();
const formatDateTime = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

export function AdminDashboardView({ data, error }: { data: AdminDashboard | null; error: string | null }) {
  const theme = useChartTheme();
  if (!data) return <Message severity="error" text={error ?? "Could not load the dashboard."} className="w-full justify-content-start" />;
  return (
    <>
      <UsersSection data={data} theme={theme} />
      <AiSection data={data} />
      <HealthSection />
      <MarketplaceSection data={data} theme={theme} />
    </>
  );
}

type Theme = ReturnType<typeof useChartTheme>;

function UsersSection({ data, theme }: { data: AdminDashboard; theme: Theme }) {
  const { users } = data;
  const { palette, legend, axis, base } = theme;
  const roleColors: Record<Role, string> = { BUYER: palette.green, SELLER: palette.blue, SUPPLIER: palette.orange, ADMIN: palette.red };
  const busiest = users.signupsByDay.reduce((a, b) => (b.count > a.count ? b : a), users.signupsByDay[0]);

  return (
    <DashboardSection title="Users" icon="pi pi-users" subtitle="Accounts, sign-ups, invites and placeholder traders" href="/admin/users" linkLabel="Manage users">
      <div className="grid">
        <StatTile label="Accounts" value={n(users.total)} note={`${n(users.active)} active`} />
        <StatTile
          label="Suspended"
          value={n(users.suspended)}
          tone={users.suspended ? "danger" : undefined}
          note={users.suspended ? "Can't sign in until reactivated" : "Nobody is suspended"}
        />
        <StatTile label="New in 30 days" value={n(users.newLast30Days)} tone={users.newLast30Days ? "success" : undefined} note="Sign-ups and accepted invites" />
        <StatTile label="Pending invites" value={n(users.pendingInvites)} note="Links not used yet" />
      </div>
      <div className="grid">
        <div className="col-12 lg:col-4">
          <ChartCard title="Accounts by role" empty={users.total ? null : "No accounts yet."}>
            <Chart
              type="doughnut"
              data={{
                labels: ROLES.map((r) => ROLE_LABELS[r]),
                datasets: [{ data: ROLES.map((r) => users.byRole[r]), backgroundColor: ROLES.map((r) => roleColors[r]), borderWidth: 0 }],
              }}
              options={{ ...base, cutout: "62%", plugins: { legend } }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
        <div className="col-12 lg:col-8">
          <ChartCard
            title="Sign-ups, last 30 days"
            takeaway={users.newLast30Days ? `Busiest day: ${dayLabel(busiest.date)} with ${busiest.count}.` : undefined}
            empty={users.newLast30Days ? null : "No new accounts in the last 30 days."}
          >
            <Chart
              type="bar"
              data={{
                labels: users.signupsByDay.map((d) => dayLabel(d.date)),
                datasets: [{ label: "New accounts", data: users.signupsByDay.map((d) => d.count), backgroundColor: palette.green, borderRadius: 3 }],
              }}
              options={{
                ...base,
                plugins: { legend: { display: false } },
                scales: { x: { ...axis, grid: { display: false } }, y: { ...axis, beginAtZero: true, ticks: { ...axis.ticks, precision: 0 } } },
              }}
              style={{ height: "100%" }}
            />
          </ChartCard>
        </div>
      </div>
      <SectionCard title="Recent sign-ins" flush>
        {users.recentSignIns.length ? (
          <ul className="list-none m-0 p-0">
            {users.recentSignIns.map((u) => (
              <li key={u.id} className="flex align-items-center justify-content-between gap-3 px-4 py-2 border-bottom-1 surface-border">
                <span className="flex flex-column min-w-0">
                  <span className="font-medium white-space-nowrap overflow-hidden text-overflow-ellipsis">{u.name}</span>
                  <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">{u.email}</small>
                </span>
                <span className="flex align-items-center gap-2 flex-shrink-0">
                  <Tag value={ROLE_LABELS[u.role]} severity="secondary" />
                  <small className="text-color-secondary">{formatDateTime(u.lastLoginAt)}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 px-4 py-3 text-color-secondary">Nobody has signed in yet.</p>
        )}
      </SectionCard>
      <PlaceholdersCard placeholders={users.placeholders} />
    </DashboardSection>
  );
}

/** Traders users added who aren't on AgriSync yet: counts and the most-added, linking to the Placeholders tab. */
function PlaceholdersCard({ placeholders: p }: { placeholders: AdminDashboard["users"]["placeholders"] }) {
  const notInvited = p.total - p.invited;
  return (
    <SectionCard
      title="Placeholder traders"
      actions={
        <Link href="/admin/users?tab=placeholders" className="text-sm no-underline">
          View and invite
        </Link>
      }
      flush
    >
      <p className="m-0 px-4 pt-3 text-color-secondary line-height-3">
        People users added as traders who aren&apos;t on AgriSync yet. Inviting them links them to everyone who added them.
      </p>
      <div className="grid px-3 pt-2">
        <StatTile label="Placeholders" value={n(p.total)} note={`${n(p.newLast30Days)} added in the last 30 days`} />
        <StatTile label="Invited" value={n(p.invited)} note="Invite pending for their email" />
        <StatTile label="Not invited yet" value={n(notInvited)} tone={notInvited ? "warning" : undefined} note="Waiting for an invite" />
      </div>
      {p.mostAdded.length ? (
        <ul className="list-none m-0 p-0">
          {p.mostAdded.map((x) => (
            <li key={x.id} className="flex align-items-center justify-content-between gap-3 px-4 py-2 border-top-1 surface-border">
              <span className="flex flex-column min-w-0">
                <span className="font-medium white-space-nowrap overflow-hidden text-overflow-ellipsis">{x.name}</span>
                <small className="text-color-secondary white-space-nowrap overflow-hidden text-overflow-ellipsis">{x.email}</small>
              </span>
              <span className="flex align-items-center gap-2 flex-shrink-0">
                <small className="text-color-secondary">
                  In {n(x.traderCount)} user{x.traderCount === 1 ? "'s" : "s'"} traders
                </small>
                {x.invited ? <Tag value="Invited" severity="info" /> : <Tag value="Not invited" severity="secondary" />}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 px-4 py-3 text-color-secondary">No placeholders. Everyone users added as a trader is on AgriSync.</p>
      )}
    </SectionCard>
  );
}

/** "On", "Off" or "Not configured" for one feature, as a tag. */
export function AiStateTag({ effective, feature, gemini }: { effective: EffectiveAi; feature: keyof EffectiveAi; gemini: boolean }) {
  if (gemini && !effective.configured) return <Tag value="Not configured" severity="warning" icon="pi pi-exclamation-triangle" />;
  return effective[feature] ? <Tag value="On" severity="success" icon="pi pi-check" /> : <Tag value="Off" severity="danger" icon="pi pi-power-off" />;
}

function AiSection({ data }: { data: AdminDashboard }) {
  const { ai } = data;
  const onCount = AI_FEATURE_LIST.filter((f) => ai.effective[f.key]).length;
  return (
    <DashboardSection
      title="AI"
      icon="pi pi-sparkles"
      subtitle={`${onCount} of ${AI_FEATURE_LIST.length} AI features on for everyone`}
      href="/admin/ai"
      linkLabel="Manage AI"
    >
      <div className="grid">
        {AI_FEATURE_LIST.map((f) => (
          <div key={f.key} className="col-12 sm:col-6 xl:col-3">
            <div className="section-card h-full p-3 flex align-items-center justify-content-between gap-2">
              <span className="flex align-items-center gap-2 font-medium">
                <i className={f.icon} />
                {f.label}
              </span>
              <AiStateTag effective={ai.effective} feature={f.key} gemini={f.gemini} />
            </div>
          </div>
        ))}
      </div>
      <div className="grid">
        <StatTile label="Saved AI chats" value={n(ai.savedChats)} note={`${n(ai.chatsLast30Days)} started in the last 30 days`} />
        <StatTile label="Working MCP tokens" value={n(ai.activeMcpTokens)} note={`${n(ai.mcpUsers)} user${ai.mcpUsers === 1 ? "" : "s"} connected an AI tool`} />
        <StatTile label="Briefs turned off" value={n(ai.briefsOffUsers)} note="Users who hid AI briefs for themselves" />
      </div>
    </DashboardSection>
  );
}

function HealthSection() {
  const { report, error } = useHealth(15_000);
  return (
    <DashboardSection title="System health" icon="pi pi-heart" subtitle="Live status, refreshed every 15 seconds" href="/admin/health" linkLabel="Full report">
      {error && !report ? (
        <Message severity="error" text={`Can't reach the API: ${error}`} className="w-full justify-content-start" />
      ) : !report ? (
        <p className="m-0 text-color-secondary">Checking…</p>
      ) : (
        <div className="grid">
          <div className="col-12 md:col-4">
            <div className="section-card h-full p-3 flex flex-column gap-2">
              <span className="text-color-secondary">Overall</span>
              <Tag value={report.label} severity={report.status === "up" ? "success" : "danger"} className="align-self-start" />
              <small className="text-color-secondary line-height-3">{report.message}</small>
            </div>
          </div>
          {report.services.map((s) => (
            <div key={s.id} className="col-12 sm:col-6 md:col">
              <div className="section-card h-full p-3 flex flex-column gap-2">
                <span className="text-color-secondary">{s.name}</span>
                <Tag value={s.label} severity={s.status === "up" ? "success" : "danger"} className="align-self-start" />
                <small className="text-color-secondary">{s.error ?? s.latency}</small>
              </div>
            </div>
          ))}
        </div>
      )}
    </DashboardSection>
  );
}

function MarketplaceSection({ data, theme }: { data: AdminDashboard; theme: Theme }) {
  const { marketplace: m } = data;
  const { palette, axis, base } = theme;
  const colors = { IN_PROGRESS: palette.blue, READY: palette.yellow, DELIVERED: palette.green, CANCELLED: palette.red };
  return (
    <section className="flex flex-column gap-3 mb-4">
      <div className="flex flex-column">
        <h2 className="m-0 text-xl font-semibold flex align-items-center gap-2">
          <i className="pi pi-shop" />
          Marketplace
        </h2>
        <small className="text-color-secondary">Activity across all buyers, sellers and suppliers</small>
      </div>
      <div className="grid">
        <StatTile label="Open demands" value={n(m.openDemands)} note="On the market feed" />
        <StatTile label="Open offers" value={n(m.openOffers)} note="Produce for sale now" />
        <StatTile label="Orders this month" value={n(m.ordersThisMonth)} note={`${n(m.ordersByStatus.DELIVERED)} delivered`} />
      </div>
      <ChartCard title="Orders this month by status" height="12rem" empty={m.ordersThisMonth ? null : "No orders this month yet."}>
        <Chart
          type="bar"
          data={{
            labels: ORDER_STATUSES.map((s) => s.label),
            datasets: [
              {
                label: "Orders",
                data: ORDER_STATUSES.map((s) => m.ordersByStatus[s.key]),
                backgroundColor: ORDER_STATUSES.map((s) => colors[s.key]),
                borderRadius: 3,
              },
            ],
          }}
          options={{
            ...base,
            indexAxis: "y",
            plugins: { legend: { display: false } },
            scales: { x: { ...axis, beginAtZero: true, ticks: { ...axis.ticks, precision: 0 } }, y: { ...axis, grid: { display: false } } },
          }}
          style={{ height: "100%" }}
        />
      </ChartCard>
    </section>
  );
}
