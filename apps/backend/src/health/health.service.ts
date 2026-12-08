import { hostname } from "node:os";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { AppConfig } from "../config/configuration.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { HealthReportDto, ServiceHealthDto } from "./dto/health-report.dto.js";

const ms = (start: number) => `${Math.round(performance.now() - start)} ms`;

const errMsg = (e: unknown): string => {
  // Connection failures often arrive as AggregateError (IPv4 + IPv6 attempts) with an empty message.
  if (e instanceof AggregateError && e.errors.length) return errMsg(e.errors[0]);
  if (e instanceof Error) {
    const cause = e.cause instanceof Error ? ` (${errMsg(e.cause)})` : "";
    return (e.message || (e as NodeJS.ErrnoException).code || e.name) + cause;
  }
  return String(e);
};

/** Which machine answers: the Azure Container App and revision when deployed there, else the OS hostname. */
function instanceName(): string {
  const { CONTAINER_APP_NAME: app, CONTAINER_APP_REVISION: revision } = process.env;
  if (app) return revision ? `${app} (${revision})` : app;
  return hostname();
}

function formatUptime(totalSeconds: number): string {
  const s = Math.floor(totalSeconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`, `${s % 60}s`].filter(Boolean).join(" ");
}

/** Builds the display-ready health report. The portal renders it as-is. */
@Injectable()
export class HealthService {
  private readonly startedAt = new Date();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  async getReport(): Promise<HealthReportDto> {
    const [database, portal] = await Promise.all([this.checkDatabase(), this.checkPortal()]);
    const services = [this.checkBackend(), database, portal];
    const down = services.filter((s) => s.status === "down");
    const allUp = down.length === 0;

    return {
      status: allUp ? "up" : "down",
      label: allUp ? "All systems operational" : "Service disruption",
      message: allUp
        ? "Database, backend and portal are up, connected and communicating."
        : `Unavailable: ${down.map((s) => s.name).join(", ")}.`,
      checkedAt: new Date().toISOString(),
      services,
    };
  }

  private checkBackend(): ServiceHealthDto {
    const mem = process.memoryUsage();
    return {
      id: "backend",
      name: "Backend API",
      status: "up",
      label: "Up",
      latency: "0 ms",
      error: null,
      details: [
        { label: "Framework", value: "NestJS" },
        { label: "Environment", value: process.env.NODE_ENV ?? "development" },
        { label: "Host", value: instanceName() },
        { label: "Runtime", value: `Node.js ${process.version}` },
        { label: "Uptime", value: formatUptime(process.uptime()) },
        { label: "Started", value: this.startedAt.toISOString() },
        { label: "Memory (RSS)", value: `${Math.round(mem.rss / 1024 / 1024)} MB` },
        { label: "Port", value: String(this.config.get("port", { infer: true })) },
      ],
    };
  }

  private async checkDatabase(): Promise<ServiceHealthDto> {
    const start = performance.now();
    const { address } = this.config.get("db", { infer: true });
    const base = { id: "database" as const, name: "PostgreSQL Database" };
    try {
      // Write a row, then read back from the same table in one transaction: proves read + write.
      const [inserted, total, [server]] = await this.prisma.$transaction([
        this.prisma.healthCheck.create({ data: { source: "api/health" }, select: { id: true } }),
        this.prisma.healthCheck.count(),
        this.prisma.$queryRaw<{ version: string; db: string }[]>`
          SELECT split_part(version(), ' ', 2) AS version, current_database() AS db`,
      ]);
      const { pool } = this.prisma;
      return {
        ...base,
        status: "up",
        label: "Up",
        latency: ms(start),
        error: null,
        details: [
          { label: "Version", value: `PostgreSQL ${server.version}` },
          { label: "Database", value: server.db },
          { label: "Host", value: address },
          { label: "Write/read test", value: `Inserted row #${inserted.id}` },
          { label: "Total health checks stored", value: String(total) },
          { label: "Pool connections", value: `${pool.totalCount} open / ${pool.idleCount} idle` },
        ],
      };
    } catch (e) {
      return {
        ...base,
        status: "down",
        label: "Down",
        latency: ms(start),
        error: errMsg(e),
        details: [{ label: "Host", value: address }],
      };
    }
  }

  private async checkPortal(): Promise<ServiceHealthDto> {
    const start = performance.now();
    const portalUrl = this.config.get("portalHealthUrl", { infer: true });
    const base = { id: "portal" as const, name: "Portal (Frontend)" };
    const note = this.config.get("portalUrlIsDefault", { infer: true })
      ? [{ label: "Note", value: "PORTAL_URL not set; using local default" }]
      : [];
    try {
      const res = await fetch(portalUrl, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return {
        ...base,
        status: "up",
        label: "Up",
        latency: ms(start),
        error: null,
        details: [
          { label: "URL", value: portalUrl },
          { label: "HTTP status", value: `${res.status} ${res.statusText}` },
          ...note,
        ],
      };
    } catch (e) {
      return {
        ...base,
        status: "down",
        label: "Down",
        latency: ms(start),
        error: errMsg(e),
        details: [{ label: "URL", value: portalUrl }, ...note],
      };
    }
  }
}
