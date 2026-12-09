import type { Metadata } from "next";
import { AdminDashboardView } from "@/components/admin/admin-dashboard";
import { PageHeader } from "@/components/page-header";
import { backendFetch, requireAdmin } from "@/lib/session";
import type { AdminDashboard } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard · AgriSync Admin" };

/** Admin home: users, AI, system health and marketplace at a glance. Every number comes from the backend. */
export default async function AdminDashboardPage() {
  const { user } = await requireAdmin();
  const res = await backendFetch("/api/admin/dashboard");
  const data: AdminDashboard | null = res.ok ? await res.json() : null;

  return (
    <>
      <PageHeader title={`Welcome, ${user.firstName}`} subtitle="How AgriSync is doing today" />
      <AdminDashboardView data={data} error={res.ok ? null : `Could not load the dashboard (HTTP ${res.status}).`} />
    </>
  );
}
