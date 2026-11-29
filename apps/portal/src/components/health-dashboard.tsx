"use client";

import { useHealth } from "@/lib/use-health";
import { ServiceCard } from "./service-card";

// Renders the backend's report verbatim; it polls in the browser so the page stays live.
export function HealthDashboard() {
  const { report, error } = useHealth();

  return (
    <section className="section">
      <h2>System health</h2>

      {error && (
        <section className="banner status-down">
          <strong>Backend unreachable</strong>
          <span>{error}</span>
        </section>
      )}

      {report && (
        <>
          <section className={`banner status-${report.status}`}>
            <strong>{report.label}</strong>
            <span>{report.message}</span>
            <small>Last checked: {report.checkedAt}</small>
          </section>
          <div className="grid">
            {report.services.map((s) => (
              <ServiceCard key={s.id} service={s} />
            ))}
          </div>
        </>
      )}

      {!report && !error && <p>Loading…</p>}
    </section>
  );
}
