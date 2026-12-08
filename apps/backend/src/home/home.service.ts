import { Injectable } from "@nestjs/common";
import { buyerProblemOf } from "../common/order-terms.js";
import { FloodsService } from "../floods/floods.service.js";
import type { User } from "../generated/prisma/client.js";
import { LocationsService } from "../locations/locations.service.js";
import { MarketService } from "../market/market.service.js";
import { OffersService } from "../offers/offers.service.js";
import type { OrderDto } from "../orders/dto/order.dto.js";
import { OrdersService } from "../orders/orders.service.js";
import { GROWING_STATUSES, ProducePlansService } from "../produce-plans/produce-plans.service.js";
import type { StockLotStateName } from "../stock/dto/stock.dto.js";
import { StockService, today } from "../stock/stock.service.js";
import { SupplyRequestsService } from "../supply-requests/supply-requests.service.js";
import { WeatherService } from "../weather/weather.service.js";
import type { HomeRequestDto, HomeSummaryDto } from "./dto/home.dto.js";
import { harvestsComingUp, weatherAlerts, within, type HomeAlert } from "./home-rules.js";

/** How many of each thing Home shows. */
const SHOWN = 3;
/** Home doesn't wait longer than this for Google. The forecasts still arrive in their cache for the next time. */
const FORECAST_WAIT_MS = 2500;

const TO_CHECK: readonly StockLotStateName[] = ["AWAITING_INSPECTION", "EXPIRING", "EXPIRED"];

const firstFew = <T>(all: T[]) => ({ items: all.slice(0, SHOWN), total: all.length });

const isAtRisk = (o: OrderDto) =>
  o.planRisk !== null ||
  buyerProblemOf({
    source: o.source,
    supply: o.buyerSupplyStatus && { status: o.buyerSupplyStatus },
    piece: o.buyerPieceStatus && { status: o.buyerPieceStatus },
  }) !== null;

/** The mobile app's Home in one call, from the same services as the full lists. */
@Injectable()
export class HomeService {
  constructor(
    private readonly orders: OrdersService,
    private readonly offers: OffersService,
    private readonly supplyRequests: SupplyRequestsService,
    private readonly stock: StockService,
    private readonly plans: ProducePlansService,
    private readonly market: MarketService,
    private readonly locations: LocationsService,
    private readonly weather: WeatherService,
    private readonly floods: FloodsService,
  ) {}

  async summary(user: User): Promise<HomeSummaryDto> {
    const day = today();
    const [orders, dealsAtRisk, supply, offer, lots, plans, market, alerts] = await Promise.all([
      this.orders.list(user, true),
      this.offers.listAtRisk(user),
      this.supplyRequests.listForBuyer(user, "PENDING"),
      this.offers.listReceived(user, "PENDING"),
      this.stock.listLots(user, {}),
      user.role === "SUPPLIER" ? this.plans.list(user) : [],
      user.role === "BUYER" ? null : this.market.insights(user, true),
      this.alerts(user, day),
    ]);

    const byDate = orders.sort((a, b) => a.date.localeCompare(b.date));
    const atRisk = byDate.filter(isAtRisk);
    const requests = [
      ...supply.map((r) => ({ at: r.createdAt, item: { supplyRequest: r } as HomeRequestDto })),
      ...offer.map((r) => ({ at: r.createdAt, item: { offerRequest: r } as HomeRequestDto })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    const growing = plans.filter((p) => (GROWING_STATUSES as readonly string[]).includes(p.status));
    const short = (market?.products ?? []).filter((p) => p.status === "SHORT");

    return {
      alerts: firstFew(alerts),
      ordersAtRisk: { items: atRisk, total: atRisk.length },
      dealsAtRisk: firstFew(dealsAtRisk),
      requestsToAnswer: firstFew(requests.map((r) => r.item)),
      ordersDue: firstFew(byDate.filter((o) => !isAtRisk(o))),
      harvests: firstFew(harvestsComingUp(growing, day)),
      lotsToCheck: firstFew(lots.filter((l) => TO_CHECK.includes(l.state))),
      needs: firstFew(short.sort((a, b) => (a.neededBy ?? "").localeCompare(b.neededBy ?? ""))),
    };
  }

  /** Best effort: Home still loads when Google is slow, down or not set up. */
  private async alerts(user: User, day: string): Promise<HomeAlert[]> {
    if (!(await this.locations.list(user)).length) return [];
    const [floods, weather] = await Promise.all([
      within(FORECAST_WAIT_MS, this.floods.forView(user, "mine").then((r) => r.points), []),
      within(FORECAST_WAIT_MS, this.weather.forView(user, "mine").then((r) => r.points), []),
    ]);
    return weatherAlerts(floods, weather, day);
  }
}
