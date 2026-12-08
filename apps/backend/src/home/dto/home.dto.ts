import { ApiProperty, ApiSchema } from "@nestjs/swagger";
import { FLOOD_SEVERITIES, type FloodSeverity } from "../../floods/normalise.js";
import { MarketProductInsightDto } from "../../market/dto/market.dto.js";
import { OfferRequestDto } from "../../offers/dto/offer.dto.js";
import { OrderDto } from "../../orders/dto/order.dto.js";
import { ProducePlanDto } from "../../produce-plans/dto/produce-plan.dto.js";
import { StockLotDto } from "../../stock/dto/stock.dto.js";
import { SupplyRequestDto } from "../../supply-requests/dto/supply-request.dto.js";
import { HOME_ALERT_KINDS } from "../home-rules.js";

const TOTAL = "How many there are in all; `items` may hold only the first few.";

@ApiSchema({ name: "HomeAlert", description: "A flood or heavy rain warning at one of your saved locations." })
export class HomeAlertDto {
  @ApiProperty({ enum: HOME_ALERT_KINDS, enumName: "HomeAlertKind" }) kind: (typeof HOME_ALERT_KINDS)[number];
  @ApiProperty({ example: "Home farm", description: "The location's name." }) place: string;
  @ApiProperty({ format: "date", description: "The first day it applies; today when it already does." }) date: string;
  @ApiProperty({ enum: FLOOD_SEVERITIES, nullable: true, type: String, description: "FLOOD only: the worst expected." })
  severity: FloodSeverity | null;
  @ApiProperty({ type: String, nullable: true, example: "Kelani Ganga", description: "FLOOD only, when known." }) river: string | null;
  @ApiProperty({ type: Number, nullable: true, example: 80, description: "HEAVY_RAIN only: rain expected that day, mm." }) rainMm: number | null;
}

@ApiSchema({ name: "HomeRequest", description: "A request waiting for your answer. Has exactly one of the two." })
export class HomeRequestDto {
  @ApiProperty({ type: SupplyRequestDto, required: false, description: "Someone offers to supply your demand or order." })
  supplyRequest?: SupplyRequestDto;
  @ApiProperty({ type: OfferRequestDto, required: false, description: "Someone asks for part of your offer." })
  offerRequest?: OfferRequestDto;
}

@ApiSchema({ name: "HomeHarvest", description: "One of your crops to harvest soon." })
export class HomeHarvestDto {
  @ApiProperty({ type: ProducePlanDto }) plan: ProducePlanDto;
  @ApiProperty({ description: "The harvest period has passed and no harvest was recorded." }) overdue: boolean;
}

@ApiSchema({ name: "HomeAlerts" })
export class HomeAlertsDto {
  @ApiProperty({ type: [HomeAlertDto] }) items: HomeAlertDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeOrders" })
export class HomeOrdersDto {
  @ApiProperty({ type: [OrderDto] }) items: OrderDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeDeals" })
export class HomeDealsDto {
  @ApiProperty({ type: [OfferRequestDto] }) items: OfferRequestDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeRequests" })
export class HomeRequestsDto {
  @ApiProperty({ type: [HomeRequestDto] }) items: HomeRequestDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeHarvests" })
export class HomeHarvestsDto {
  @ApiProperty({ type: [HomeHarvestDto] }) items: HomeHarvestDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeLots" })
export class HomeLotsDto {
  @ApiProperty({ type: [StockLotDto] }) items: StockLotDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeNeeds" })
export class HomeNeedsDto {
  @ApiProperty({ type: [MarketProductInsightDto] }) items: MarketProductInsightDto[];
  @ApiProperty({ description: TOTAL }) total: number;
}

@ApiSchema({ name: "HomeSummary", description: "What needs you now: up to 3 of each, except orders at risk, which are all here." })
export class HomeSummaryDto {
  @ApiProperty({
    type: HomeAlertsDto,
    description: "Floods (next 7 days) and heavy rain (50 mm or more in a day, next 3 days) at your saved locations. Empty when the forecasts can't be reached in time.",
  })
  alerts: HomeAlertsDto;

  @ApiProperty({ type: HomeOrdersDto, description: "Open orders whose crop failed or came in short, or that the buyer no longer wants. All of them." })
  ordersAtRisk: HomeOrdersDto;

  @ApiProperty({ type: HomeDealsDto, description: "What you asked to buy from a crop that failed or came in short, until it arrives or is called off." })
  dealsAtRisk: HomeDealsDto;

  @ApiProperty({ type: HomeRequestsDto, description: "Requests waiting for your answer, newest first." }) requestsToAnswer: HomeRequestsDto;
  @ApiProperty({ type: HomeOrdersDto, description: "The other open orders, next delivery first." }) ordersDue: HomeOrdersDto;

  @ApiProperty({ type: HomeHarvestsDto, description: "Suppliers: crops to harvest within 14 days, or overdue. Empty for others." })
  harvests: HomeHarvestsDto;

  @ApiProperty({ type: HomeLotsDto, description: "Stock awaiting inspection, close to its best-before day, or past it." }) lotsToCheck: HomeLotsDto;

  @ApiProperty({
    type: HomeNeedsDto,
    description: "Sellers and suppliers: products others need that the market is short of, soonest needed first. Empty for buyers.",
  })
  needs: HomeNeedsDto;
}
