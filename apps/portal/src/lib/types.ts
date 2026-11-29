// Mirrors docs/openapi.yaml — the backend owns all values and wording.
export interface Detail {
  label: string;
  value: string;
}

export interface ServiceHealth {
  id: string;
  name: string;
  status: string;
  label: string;
  latency: string;
  error: string | null;
  details: Detail[];
}

export interface HealthReport {
  status: string;
  label: string;
  message: string;
  checkedAt: string;
  services: ServiceHealth[];
}
