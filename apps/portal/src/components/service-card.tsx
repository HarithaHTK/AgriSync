import { Card } from "primereact/card";
import { Tag } from "primereact/tag";
import type { ServiceHealth } from "@/lib/types";
import { DetailList } from "./detail-list";

export function ServiceCard({ service }: { service: ServiceHealth }) {
  const up = service.status === "up";
  return (
    <Card
      className={`h-full border-top-3 ${up ? "border-green-500" : "border-red-500"}`}
      title={
        <div className="flex justify-content-between align-items-center gap-2">
          <span className="text-lg">{service.name}</span>
          <Tag value={service.label} severity={up ? "success" : "danger"} rounded />
        </div>
      }
      subTitle={`Response time: ${service.latency}`}
    >
      {service.error && (
        <p className="mt-0 text-red-500 text-sm" style={{ wordBreak: "break-word", fontFamily: "ui-monospace, monospace" }}>
          {service.error}
        </p>
      )}
      <DetailList items={service.details} />
    </Card>
  );
}
