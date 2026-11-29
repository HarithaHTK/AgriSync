import type { Metadata } from "next";
import { HealthDashboard } from "@/components/health-dashboard";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "System health · AgriSync Admin" };

export default async function AdminHealthPage() {
  await requireAdmin();
  return (
    <>
      <h1 className="text-3xl mt-0 mb-4">System health</h1>
      <HealthDashboard />
    </>
  );
}
