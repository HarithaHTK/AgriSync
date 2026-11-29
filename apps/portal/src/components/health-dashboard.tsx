"use client";

import { Message } from "primereact/message";
import { Skeleton } from "primereact/skeleton";
import { useHealth } from "@/lib/use-health";
import { ServiceCard } from "./service-card";

// Renders the backend's report verbatim; it polls in the browser so the page stays live.
export function HealthDashboard() {
  const { report, error } = useHealth();

  return (
    <section className="mb-5">
      <h2 className="text-xl mt-0 mb-3">System health</h2>

      {error && (
        <Message
          severity="error"
          className="w-full justify-content-start mb-4"
          content={
            <div className="flex flex-column gap-1">
              <strong>Backend unreachable</strong>
              <span>{error}</span>
            </div>
          }
        />
      )}

      {report && (
        <>
          <Message
            severity={report.status === "up" ? "success" : "error"}
            className="w-full justify-content-start mb-4"
            content={
              <div className="flex flex-column gap-1">
                <strong>{report.label}</strong>
                <span>{report.message}</span>
                <small className="text-color-secondary">Last checked: {report.checkedAt}</small>
              </div>
            }
          />
          <div className="grid">
            {report.services.map((s) => (
              <div key={s.id} className="col-12 md:col-6 lg:col-4">
                <ServiceCard service={s} />
              </div>
            ))}
          </div>
        </>
      )}

      {!report && !error && (
        <div className="grid" aria-busy="true" aria-label="Loading">
          {[0, 1, 2].map((i) => (
            <div key={i} className="col-12 md:col-6 lg:col-4">
              <Skeleton height="10rem" />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
