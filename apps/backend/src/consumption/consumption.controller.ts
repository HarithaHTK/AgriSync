import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBadRequestResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import type { User } from "../generated/prisma/client.js";
import { ConsumptionService } from "./consumption.service.js";
import {
  ConsumptionRowDto,
  CreateConsumptionDto,
  ListConsumptionQueryDto,
  UpdateConsumptionDto,
} from "./dto/consumption.dto.js";

@ApiTags("consumption")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in, but not a buyer or seller." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER")
@Controller("consumption")
export class ConsumptionController {
  constructor(private readonly consumption: ConsumptionService) {}

  @Get()
  @ApiOperation({
    summary: "List your consumption for one period type",
    description:
      "Returns your entered records for the period plus calculated rollups: a WEEKLY row for every " +
      "Mon–Sun week where all 7 days have daily records, and a MONTHLY row for every calendar month " +
      "fully covered by daily records and/or entered weeks inside the month. Entered weekly or monthly " +
      "figures are never split into smaller periods.",
  })
  @ApiOkResponse({ type: [ConsumptionRowDto] })
  @ApiBadRequestResponse({ description: "Invalid period." })
  list(@CurrentUser() user: User, @Query() query: ListConsumptionQueryDto): Promise<ConsumptionRowDto[]> {
    return this.consumption.list(user, query.period);
  }

  @Post()
  @ApiOperation({ summary: "Add consumption for a day, week or month (one record per product)" })
  @ApiCreatedResponse({ type: [ConsumptionRowDto] })
  @ApiBadRequestResponse({ description: "Validation failed, or the period starts in the future." })
  create(@CurrentUser() user: User, @Body() dto: CreateConsumptionDto): Promise<ConsumptionRowDto[]> {
    return this.consumption.create(user, dto);
  }

  @Patch(":id")
  @ApiOperation({
    summary: "Edit one of your entered consumption records",
    description:
      "Change the date, product, quantity, unit or amount spent. The period type (daily / weekly / monthly) " +
      "can't change; calculated rollups update automatically.",
  })
  @ApiOkResponse({ type: ConsumptionRowDto })
  @ApiBadRequestResponse({ description: "Validation failed, or the product isn't yours." })
  @ApiNotFoundResponse({ description: "No such record of yours." })
  update(
    @CurrentUser() user: User,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateConsumptionDto,
  ): Promise<ConsumptionRowDto> {
    return this.consumption.update(user, id, dto);
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Delete one of your entered consumption records" })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ description: "No such record of yours." })
  remove(@CurrentUser() user: User, @Param("id", new ParseUUIDPipe()) id: string): Promise<void> {
    return this.consumption.remove(user, id);
  }
}
