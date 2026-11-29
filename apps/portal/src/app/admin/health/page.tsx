import type { Metadata } from "next";
import { HealthDashboard } from "@/components/health-dashboard";
import { PageHeader } from "@/components/page-header";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "System health · AgriSync Admin" };

export default async function AdminHealthPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="System health" subtitle="Live status of AgriSync services" />
      <HealthDashboard />
    </>
  );
}
