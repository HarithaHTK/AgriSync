import { Controller, Get, HttpStatus, Res } from "@nestjs/common";
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { Response } from "express";
import { HealthService } from "./health.service.js";
import { HealthReportDto } from "./dto/health-report.dto.js";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @ApiOperation({
    operationId: "getHealth",
    summary: "Status of backend, database and portal",
    description:
      "The backend checks itself, performs a write + read round-trip against PostgreSQL, " +
      "and probes the portal over HTTP. The response is display-ready: the portal renders it as-is.",
  })
  @ApiOkResponse({ type: HealthReportDto, description: "All services are up." })
  @ApiServiceUnavailableResponse({
    type: HealthReportDto,
    description: "One or more services are down (same body shape).",
  })
  async getHealth(@Res({ passthrough: true }) res: Response): Promise<HealthReportDto> {
    const report = await this.health.getReport();
    res.status(report.status === "up" ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
