import { useEffect, useState } from "react";
import type { HealthReport } from "./types";

// Fetches the backend report on an interval. No interpretation happens here:
// the body (200 or 503) is rendered exactly as the backend sent it.
export function useHealth(intervalMs = 5000) {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/health")
        .then((r) => r.json())
        .then((data: HealthReport) => {
          setReport(data);
          setError(null);
        })
        .catch((e: Error) => setError(e.message));

    load();
    const id = setInterval(load, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return { report, error };
}
