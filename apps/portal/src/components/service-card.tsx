import { Tag } from "primereact/tag";
import type { ServiceHealth } from "@/lib/types";
import { DetailList } from "./detail-list";
import { SectionCard } from "./section-card";

export function ServiceCard({ service }: { service: ServiceHealth }) {
  const up = service.status === "up";
  return (
    <SectionCard
      className="h-full"
      title={service.name}
      actions={<Tag value={service.label} severity={up ? "success" : "danger"} />}
    >
      <p className="mt-0 mb-2 text-color-secondary">Response time: {service.latency}</p>
      {service.error && (
        <p className="mt-0 text-sm app-error-text" style={{ wordBreak: "break-word", fontFamily: "ui-monospace, monospace" }}>
          {service.error}
        </p>
      )}
      <DetailList items={service.details} />
    </SectionCard>
  );
}
