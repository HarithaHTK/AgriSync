import { ApiProperty, ApiSchema } from "@nestjs/swagger";

export const MARKET_BALANCES = ["SHORT", "COVERED_LATER", "COVERED", "NO_DEMAND"] as const;
export type MarketBalanceName = (typeof MARKET_BALANCES)[number];

@ApiSchema({ name: "MarketPriceRange", description: "LKR per unit across the offers for sale now." })
export class MarketPriceRangeDto {
  @ApiProperty() min: number;
  @ApiProperty() max: number;
  @ApiProperty({ description: "Average weighted by available quantity." }) avg: number;
}

@ApiSchema({ name: "MarketSupplyByRole", description: "Quantity for sale, by who posted it." })
export class MarketSupplyByRoleDto {
  @ApiProperty({ description: "Suppliers' own produce, not from stock (the Market's Produced tab)." }) producers: number;
  @ApiProperty({ description: "Stock posted by sellers, and by suppliers from their stock." }) sellers: number;
  @ApiProperty({ description: "Buyers' extra stock." }) buyers: number;
}

@ApiSchema({
  name: "MarketProductInsight",
  description: "Demand vs supply for one product on the market (grouped by product name and unit across users).",
})
export class MarketProductInsightDto {
  @ApiProperty() product: string;
  @ApiProperty({ type: String, nullable: true }) category: string | null;
  @ApiProperty() unit: string;
  @ApiProperty({ description: "Still needed: remaining on open demand posts." }) needed: number;
  @ApiProperty({ description: "Already agreed or supplied on those posts." }) arranged: number;
  @ApiProperty({ description: "Open demand posts." }) posts: number;
  @ApiProperty({ description: "Distinct users asking." }) requesters: number;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "Earliest day something is still needed." })
  neededBy: string | null;
  @ApiProperty({ description: "For sale now (open offers available from today or earlier)." }) forSale: number;
  @ApiProperty({ description: "Open offers for sale now." }) offers: number;
  @ApiProperty({ description: "Distinct users selling now." }) sellers: number;
  @ApiProperty({ type: MarketPriceRangeDto, nullable: true }) price: MarketPriceRangeDto | null;
  @ApiProperty({ type: MarketSupplyByRoleDto }) forSaleBy: MarketSupplyByRoleDto;
  @ApiProperty({ description: "Coming to market (open offers available from a later day)." }) coming: number;
  @ApiProperty({ description: "Of what's coming, posted by producers (suppliers)." }) comingFromProducers: number;
  @ApiProperty({ format: "date", type: String, nullable: true, description: "Earliest day more comes to market." })
  nextFrom: string | null;
  @ApiProperty({ description: "forSale + coming − needed. Negative means the market is short." }) balance: number;
  @ApiProperty({
    enum: MARKET_BALANCES,
    description: "SHORT: not enough even with what's coming. COVERED_LATER: enough once coming supply arrives. COVERED: enough for sale now. NO_DEMAND: supply only.",
  })
  status: MarketBalanceName;
}

@ApiSchema({ name: "MarketWeekLine", description: "One product's quantity in a week." })
export class MarketWeekLineDto {
  @ApiProperty() product: string;
  @ApiProperty() unit: string;
  @ApiProperty() quantity: number;
  @ApiProperty({ description: "Coming lines only: of the quantity, posted by producers." }) fromProducers: number;
}

@ApiSchema({ name: "MarketWeek", description: "What comes to market and what's needed in one week (Monday start)." })
export class MarketWeekDto {
  @ApiProperty({ format: "date" }) weekStart: string;
  @ApiProperty({ type: [MarketWeekLineDto], description: "Supply that becomes available that week." }) coming: MarketWeekLineDto[];
  @ApiProperty({ type: [MarketWeekLineDto], description: "Demand still needed by a day that week." }) needed: MarketWeekLineDto[];
}

@ApiSchema({ name: "MarketUnitTotal", description: "A quantity summed per unit." })
export class MarketUnitTotalDto {
  @ApiProperty() unit: string;
  @ApiProperty() needed: number;
  @ApiProperty() forSale: number;
  @ApiProperty() coming: number;
}

@ApiSchema({ name: "MarketTotals", description: "Market-wide counts and quantities." })
export class MarketTotalsDto {
  @ApiProperty() productsInDemand: number;
  @ApiProperty() productsShort: number;
  @ApiProperty() productsForSale: number;
  @ApiProperty() demandPosts: number;
  @ApiProperty() offersForSale: number;
  @ApiProperty() offersComing: number;
  @ApiProperty({ format: "date", type: String, nullable: true }) nextFrom: string | null;
  @ApiProperty({ type: [MarketUnitTotalDto] }) byUnit: MarketUnitTotalDto[];
}

@ApiSchema({
  name: "MarketInsights",
  description: "What the market needs, what's for sale now, and what's coming, from the posts and offers you can see (yours included).",
})
export class MarketInsightsDto {
  @ApiProperty({ type: MarketTotalsDto }) totals: MarketTotalsDto;
  @ApiProperty({ type: [MarketProductInsightDto], description: "Short first, then by most needed." }) products: MarketProductInsightDto[];
  @ApiProperty({ type: [MarketWeekDto], description: "This week and the next 7, oldest first; earlier needs fall in this week." })
  weeks: MarketWeekDto[];
}
