import { ApiProperty, ApiSchema } from "@nestjs/swagger";

// @ApiSchema names keep the published schema names (HealthReport, …) independent of the class names.

export const STATUSES = ["up", "down"] as const;
export type Status = (typeof STATUSES)[number];

export const SERVICE_IDS = ["backend", "database", "portal"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

@ApiSchema({ name: "Detail" })
export class DetailDto {
  @ApiProperty({ example: "Version" })
  label: string;

  @ApiProperty({ example: "PostgreSQL 16.14" })
  value: string;
}

@ApiSchema({ name: "ServiceHealth", description: "Status of one service, display-ready." })
export class ServiceHealthDto {
  @ApiProperty({ enum: SERVICE_IDS, enumName: "ServiceId", example: "database" })
  id: ServiceId;

  @ApiProperty({ example: "PostgreSQL Database" })
  name: string;

  @ApiProperty({ enum: STATUSES, enumName: "Status", example: "up" })
  status: Status;

  @ApiProperty({ description: "Display label for the status.", example: "Up" })
  label: string;

  @ApiProperty({ description: "How long the check took, display-ready.", example: "3 ms" })
  latency: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "Why the service is down; null when it is up.",
    example: null,
  })
  error: string | null;

  @ApiProperty({ type: [DetailDto], description: "Label/value rows to display, in order." })
  details: DetailDto[];
}

@ApiSchema({ name: "HealthReport", description: "Overall status plus one entry per service." })
export class HealthReportDto {
  @ApiProperty({ enum: STATUSES, enumName: "Status", example: "up" })
  status: Status;

  @ApiProperty({ example: "All systems operational" })
  label: string;

  @ApiProperty({ example: "Database, backend and portal are up, connected and communicating." })
  message: string;

  @ApiProperty({ format: "date-time", example: "2026-11-29T09:00:00.000Z" })
  checkedAt: string;

  @ApiProperty({ type: [ServiceHealthDto] })
  services: ServiceHealthDto[];
}
