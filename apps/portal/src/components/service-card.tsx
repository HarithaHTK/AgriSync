import type { ServiceHealth } from "@/lib/types";

export function ServiceCard({ service }: { service: ServiceHealth }) {
  return (
    <article className={`card status-${service.status}`}>
      <header className="card-head">
        <h2>{service.name}</h2>
        <span className="pill">{service.label}</span>
      </header>
      <p className="latency">Response time: {service.latency}</p>
      {service.error && <p className="error">{service.error}</p>}
      <dl>
        {service.details.map((d) => (
          <div key={d.label} className="row">
            <dt>{d.label}</dt>
            <dd>{d.value}</dd>
          </div>
        ))}
      </dl>
    </article>
  );
}
