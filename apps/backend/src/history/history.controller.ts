import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from "@nestjs/swagger";
import { AuthGuard, CurrentUser, Roles } from "../auth/auth.guard.js";
import { SESSION_COOKIE } from "../auth/auth.service.js";
import { ImportCsvDto, ImportPreviewDto, ImportResultDto } from "../common/import.js";
import type { User } from "../generated/prisma/client.js";
import { HistoryService } from "./history.service.js";

const TRADER_NOTE =
  "trader_email is required: it links each deal to that trader's AgriSync account, or adds them to your traders as " +
  "not on AgriSync yet (you can invite them). Saved rows are read-only history only you see.";

@ApiTags("orders")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("orders/import")
export class OrdersImportController {
  constructor(private readonly history: HistoryService) {}

  @Post("preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check an orders CSV without saving",
    description: `Columns: direction (to_fill|placed),date,product,quantity,unit,unit_price,trader_name,trader_email,trader_phone,status (delivered|cancelled),notes. ${TRADER_NOTE}`,
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  preview(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.history.preview("orders", user, dto.csv);
  }

  @Post()
  @ApiOperation({ summary: "Import the accepted rows of an orders CSV" })
  @ApiCreatedResponse({ type: ImportResultDto })
  import(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.history.import("orders", user, dto.csv);
  }
}

@ApiTags("requests")
@ApiCookieAuth(SESSION_COOKIE)
@ApiUnauthorizedResponse({ description: "Not signed in." })
@ApiForbiddenResponse({ description: "Signed in as an admin." })
@UseGuards(AuthGuard)
@Roles("BUYER", "SELLER", "SUPPLIER")
@Controller("requests/import")
export class RequestsImportController {
  constructor(private readonly history: HistoryService) {}

  @Post("preview")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Check a requests CSV without saving",
    description: `Columns: direction (selling|buying),date,product,quantity,unit,unit_price,trader_name,trader_email,trader_phone,status (accepted|rejected|withdrawn|cancelled),reject_reason,notes. Accepted selling rows also get a delivered order. ${TRADER_NOTE}`,
  })
  @ApiOkResponse({ type: ImportPreviewDto })
  preview(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportPreviewDto> {
    return this.history.preview("requests", user, dto.csv);
  }

  @Post()
  @ApiOperation({ summary: "Import the accepted rows of a requests CSV" })
  @ApiCreatedResponse({ type: ImportResultDto })
  import(@CurrentUser() user: User, @Body() dto: ImportCsvDto): Promise<ImportResultDto> {
    return this.history.import("requests", user, dto.csv);
  }
}
