import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { SupplyDemandService } from "../supply-demand/supply-demand.service.js";
import { buyerProblemOf, ORDER_TERMS_INCLUDE, orderTerms } from "../common/order-terms.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { MARKET_ROLES, normalizeVisibleTo } from "../common/visible-to.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { DEMAND_INCLUDE, milli, toDemandDto } from "../supply-demand/demand.mapper.js";
import {
  isRealDate,
  notArrangedOf,
  REQUEST_INCLUDE,
  SupplyRequestsService,
  TARGET_ORDER_INCLUDE,
  unassignedOf,
} from "../supply-requests/supply-requests.service.js";
import type {
  CreateProduceOfferDto,
  ListProduceOffersQueryDto,
  OfferPosterRole,
  OfferRequestDto,
  OfferRequestPurpose,
  ProduceOfferDto,
  SendOfferRequestDto,
  UpdateProduceOfferDto,
  LinkOfferRequestDto,
  RetargetOfferRequestDto,
} from "./dto/offer.dto.js";
import { StockLotsService } from "../stock/stock-lots.service.js";
import { OfferSyncService } from "./offer-sync.service.js";
import { lockRow } from "../common/lock.js";
import { isDealOver, purposeOf } from "./deal-over.js";
import { marketSectionOf } from "./market-section.js";
import { factsOf, notify } from "../notifications/notify.js";
import { isPreHarvest, planHeadroomMilli, planRiskOf } from "../produce-plans/plan-capacity.js";

const PARTY = { select: { firstName: true, lastName: true, role: true } } as const;

/** A plan's state as needed to tell whether deals on its future harvest are at risk. */
const PLAN_RISK_SELECT = {
  select: { status: true, harvestedQuantity: true, offers: { select: { taken: true } } },
} as const satisfies Prisma.ProduceOffer$producePlanArgs;

const OFFER_REQUEST_INCLUDE = {
  offer: { select: { status: true, available: true, producePlan: PLAN_RISK_SELECT } },
  requester: PARTY,
  poster: PARTY,
  supplyRequest: { select: { order: { select: { id: true } }, piece: { select: { status: true } } } },
} as const satisfies Prisma.OfferRequestInclude;
type OfferRequestRow = Prisma.OfferRequestGetPayload<{ include: typeof OFFER_REQUEST_INCLUDE }>;

const OFFER_INCLUDE = {
  user: PARTY,
  producePlan: { select: { status: true, harvestFrom: true, harvestUntil: true, expectedQuantity: true } },
  listedFrom: { select: { id: true } },
} as const satisfies Prisma.ProduceOfferInclude;
type OfferRow = Prisma.ProduceOfferGetPayload<{ include: typeof OFFER_INCLUDE }>;

const MINE_INCLUDE = {
  ...OFFER_INCLUDE,
  requests: { orderBy: { createdAt: "desc" }, include: OFFER_REQUEST_INCLUDE },
  stockLot: { select: { id: true, code: true, bestBefore: true } },
} as const satisfies Prisma.ProduceOfferInclude;
type MineRow = Prisma.ProduceOfferGetPayload<{ include: typeof MINE_INCLUDE }>;

/**
 * Whose offers each role can request: everyone can buy from everyone. Buyers request for one of their demands (which
 * is how a buyer's excess stock reaches another buyer); sellers and suppliers for one of their orders, a stock demand
 * or their own stock. See docs/qa/business-rule-decisions.md.
 */
const REQUESTABLE_FOR: Partial<Record<User["role"], OfferPosterRole[]>> = {
  BUYER: ["BUYER", "SELLER", "SUPPLIER"],
  SELLER: ["BUYER", "SELLER", "SUPPLIER"],
  SUPPLIER: ["BUYER", "SELLER", "SUPPLIER"],
};

const today = () => toIso(new Date());
const isExpired = (o: { availableUntil: Date | null }) => !!o.availableUntil && toIso(o.availableUntil) < today();
/** Not on hand yet: a crop still in the ground, or produce only available from a later day. */
const isUpcoming = (o: { availableFrom: Date; producePlan: { status: string } | null }) =>
  (!!o.producePlan && isPreHarvest(o.producePlan.status)) || toIso(o.availableFrom) > today();
const posterRole = (role: User["role"]): OfferPosterRole => (role === "SUPPLIER" ? "SUPPLIER" : role === "BUYER" ? "BUYER" : "SELLER");
const party = (u: { firstName: string; lastName: string }) => ({ firstName: u.firstName, lastName: u.lastName });

function toRequestDto(r: OfferRequestRow, posterView = false): OfferRequestDto {
  return {
    id: r.id,
    status: r.status,
    offerId: r.offerId,
    offerStatus: r.offer?.status ?? null,
    requesterId: r.requesterId,
    requester: party(r.requester),
    requesterRole: r.requester.role === "SUPPLIER" ? "SUPPLIER" : r.requester.role === "SELLER" ? "SELLER" : "BUYER",
    poster: party(r.poster),
    posterRole: posterRole(r.poster.role),
    demandId: r.demandId,
    portionId: r.portionId,
    portionDueDate: r.portionDueDate ? toIso(r.portionDueDate) : null,
    orderId: r.orderId,
    purpose: purposeOf(r),
    stockOfferId: r.stockOfferId,
    receivedAt: r.receivedAt?.toISOString() ?? null,
    product: r.productName,
    unit: r.unit,
    quantity: r.quantity.toNumber(),
    unitPrice: r.unitPrice.toNumber(),
    date: toIso(r.date),
    notes: r.notes,
    rejectReason: r.rejectReason,
    supplyRequestId: r.supplyRequestId,
    dealOrderId: r.supplyRequest?.order?.id ?? null,
    pieceStatus: r.supplyRequest?.piece?.status ?? null,
    planRisk:
      (r.status === "ACCEPTED" || r.status === "PENDING") && r.offer?.producePlan
        ? planRiskOf(r.offer.producePlan, r.offer.producePlan.offers)
        : null,
    exceedsAvailable:
      posterView && r.status === "PENDING" && !!r.offer && milli(r.quantity.toNumber()) > milli(r.offer.available.toNumber()),
    decidedAt: r.decidedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

function toOfferDto(o: OfferRow | MineRow): ProduceOfferDto {
  const requests = "requests" in o ? o.requests.map((r) => toRequestDto(r, true)) : [];
  return {
    id: o.id,
    posterId: o.userId,
    postedBy: party(o.user),
    posterRole: posterRole(o.user.role),
    section: marketSectionOf({ posterRole: posterRole(o.user.role), stockLotId: o.stockLotId, listedFromStock: !!o.listedFrom }),
    product: o.productName,
    category: o.category,
    unit: o.unit,
    quantity: o.quantity.toNumber(),
    unitPrice: o.unitPrice.toNumber(),
    availableFrom: toIso(o.availableFrom),
    availableUntil: o.availableUntil ? toIso(o.availableUntil) : null,
    location: o.location,
    notes: o.notes,
    taken: o.taken.toNumber(),
    available: o.available.toNumber(),
    status: o.status,
    visibleTo: normalizeVisibleTo(o.visibleTo),
    expired: isExpired(o),
    pendingRequests: requests.filter((r) => r.status === "PENDING").length,
    requests,
    fromLot: "stockLot" in o && o.stockLot ? { id: o.stockLot.id, code: o.stockLot.code } : null,
    producePlanId: o.producePlanId,
    plan: o.producePlan
      ? {
          status: o.producePlan.status,
          harvestFrom: toIso(o.producePlan.harvestFrom),
          harvestUntil: o.producePlan.harvestUntil ? toIso(o.producePlan.harvestUntil) : null,
          expectedQuantity: o.producePlan.expectedQuantity.toNumber(),
        }
      : null,
    upcoming: isUpcoming(o),
    closedAt: o.closedAt?.toISOString() ?? null,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  };
}

function checkDates(from: string, until: string | null | undefined) {
  if (!isRealDate(from)) throw new BadRequestException("Choose a valid available-from date.");
  if (until == null) return;
  if (!isRealDate(until)) throw new BadRequestException("Choose a valid available-until date.");
  if (until < from) throw new BadRequestException("Available until can't be before available from.");
}

/**
 * Produce offers: sellers and suppliers publish produce they have; buyers request part of one for a demand and
 * sellers for an order or their own stock. The poster accepting a request turns it into the same deal as an accepted feed request
 * (via SupplyRequestsService), and the offer's available quantity follows its deals (OfferSyncService).
 */
@Injectable()
export class OffersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supplyRequests: SupplyRequestsService,
    private readonly sync: OfferSyncService,
    private readonly stockLots: StockLotsService,
    private readonly supplyDemand: SupplyDemandService,
  ) {}

  // ---- Offers ----

  /** The market: everyone but admins sees sellers' and suppliers' offers, never their own. */
  async listMarket(user: User, query: ListProduceOffersQueryDto): Promise<ProduceOfferDto[]> {
    const rows = await this.prisma.produceOffer.findMany({
      where: {
        userId: { not: user.id },
        // The poster chooses who sees each offer.
        visibleTo: { has: user.role },
        // Drafts are only in their poster's My produce.
        status: query.status ?? { not: "DRAFT" },
      },
      // OPEN sorts before CLOSED (enum order), then most recently changed first.
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      include: OFFER_INCLUDE,
    });
    const offers = rows.map(toOfferDto);
    if (query.availability === "now") return offers.filter((o) => !o.upcoming);
    if (query.availability === "upcoming") return offers.filter((o) => o.upcoming);
    return offers;
  }

  async listMine(user: User): Promise<ProduceOfferDto[]> {
    const rows = await this.prisma.produceOffer.findMany({
      where: { userId: user.id },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: MINE_INCLUDE,
    });
    return rows.map(toOfferDto);
  }

  private async mine(user: User, id: string): Promise<MineRow> {
    const row = await this.prisma.produceOffer.findFirst({ where: { id, userId: user.id }, include: MINE_INCLUDE });
    if (!row) throw new NotFoundException("Offer not found.");
    return row;
  }

  async create(user: User, dto: CreateProduceOfferDto): Promise<ProduceOfferDto> {
    checkDates(dto.availableFrom, dto.availableUntil);
    if (dto.fromRequestId && dto.producePlanId) throw new BadRequestException("Choose a stock purchase or a produce plan, not both.");
    if (dto.producePlanId) {
      const planId = dto.producePlanId;
      // Locked so two offers made at once can't both fit in what's left of the harvest.
      const created = await this.prisma.$transaction(async (tx) => {
        await lockRow(tx, "produce_plans", planId);
        await this.checkPlanOffer(tx, user, planId, { offerId: null, unit: dto.unit, quantity: dto.quantity, availableFrom: dto.availableFrom });
        return this.insert(tx, user, dto);
      });
      return toOfferDto(created);
    }
    if (!dto.fromRequestId) return toOfferDto(await this.insert(this.prisma, user, dto));
    const created = await this.prisma.$transaction(async (tx) => {
      const req = await tx.offerRequest.findFirst({ where: { id: dto.fromRequestId, requesterId: user.id } });
      if (!req || !req.forStock) throw new BadRequestException("Choose one of your stock purchases.");
      if (req.status !== "ACCEPTED") throw new BadRequestException("That stock purchase hasn't been accepted.");
      if (req.stockOfferId) throw new BadRequestException("You've already listed that stock. Edit that offer instead.");
      if (dto.unit !== req.unit) throw new BadRequestException(`You bought that stock in ${req.unit}; list it in ${req.unit}.`);
      if (milli(dto.quantity) > milli(req.quantity.toNumber())) {
        throw new BadRequestException(`You bought ${req.quantity.toNumber()} ${req.unit}; list that much or less.`);
      }
      const offer = await this.insert(tx, user, dto);
      // Guarded so two submits can't both link the same purchase.
      const { count } = await tx.offerRequest.updateMany({ where: { id: req.id, stockOfferId: null }, data: { stockOfferId: offer.id } });
      if (!count) throw new BadRequestException("You've already listed that stock. Edit that offer instead.");
      return offer;
    });
    return toOfferDto(created);
  }

  /**
   * The rules for selling a crop before harvest: the plan is still growing, the offer is in the plan's unit, isn't on
   * sale before the harvest starts, and all the plan's offers together promise no more than the expected harvest
   * (see plan-capacity.ts). Call with the plan row locked.
   */
  private async checkPlanOffer(
    tx: Prisma.TransactionClient,
    user: User,
    planId: string,
    o: { offerId: string | null; unit: string; quantity: number; availableFrom: string; closing?: boolean },
  ) {
    const plan = await tx.producePlan.findFirst({
      where: { id: planId, userId: user.id },
      include: { offers: { select: { id: true, status: true, quantity: true, taken: true } } },
    });
    if (!plan) throw new BadRequestException("Choose one of your produce plans.");
    if (plan.status === "HARVESTED" || plan.status === "FAILED") {
      throw new BadRequestException(`This crop is ${plan.status.toLowerCase()}; sell its stock from My stocks instead.`);
    }
    if (o.unit !== plan.unit) throw new BadRequestException(`This plan is in ${plan.unit}; sell it in ${plan.unit}.`);
    if (o.availableFrom < toIso(plan.harvestFrom)) {
      throw new BadRequestException(`This crop is harvested from ${toIso(plan.harvestFrom)}; it can't be on sale before then.`);
    }
    if (o.closing) return;
    const headroom = planHeadroomMilli(plan.expectedQuantity, plan.offers, o.offerId);
    if (milli(o.quantity) > headroom) {
      const expected = plan.expectedQuantity.toNumber();
      throw new BadRequestException(
        `You expect to harvest ${expected} ${plan.unit} and your other offers of this crop already promise ` +
          `${(milli(expected) - headroom) / 1000} ${plan.unit}; offer at most ${headroom / 1000} ${plan.unit} here.`,
      );
    }
  }

  private insert(db: Prisma.TransactionClient | PrismaService, user: User, dto: CreateProduceOfferDto): Promise<MineRow> {
    return db.produceOffer.create({
      data: {
        userId: user.id,
        productName: dto.product,
        category: dto.category || null,
        unit: dto.unit,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        availableFrom: toDate(dto.availableFrom),
        availableUntil: dto.availableUntil ? toDate(dto.availableUntil) : null,
        location: dto.location || null,
        notes: dto.notes || null,
        producePlanId: dto.producePlanId ?? null,
        available: dto.quantity,
        // Saved to My produce first; the poster adds it to the market (PATCH status OPEN) when ready.
        status: "DRAFT",
      },
      include: MINE_INCLUDE,
    });
  }

  async update(user: User, id: string, dto: UpdateProduceOfferDto): Promise<ProduceOfferDto> {
    const offer = await this.mine(user, id);
    const from = dto.availableFrom ?? toIso(offer.availableFrom);
    const until = dto.availableUntil !== undefined ? dto.availableUntil : offer.availableUntil ? toIso(offer.availableUntil) : null;
    checkDates(from, until);

    const taken = offer.taken.toNumber();
    const quantity = dto.quantity ?? offer.quantity.toNumber();
    if (milli(quantity) < milli(taken)) {
      throw new BadRequestException(`${taken} ${offer.unit} is already taken; the quantity can't go below that.`);
    }
    // Posted from a stock lot: its quantity was set aside from the lot, so it changes only from My stocks.
    if (
      offer.stockLotId &&
      ((dto.quantity !== undefined && milli(dto.quantity) !== milli(offer.quantity.toNumber())) ||
        (dto.unit !== undefined && dto.unit !== offer.unit) ||
        (dto.product !== undefined && dto.product !== offer.productName))
    ) {
      throw new BadRequestException(
        "This was posted from My stocks, so its product, unit and quantity can't change here. Take it back there and post it again.",
      );
    }
    if (dto.unit && dto.unit !== offer.unit && offer.requests.length) {
      throw new BadRequestException("This offer already has requests, so its unit can't change. Close it and post a new one.");
    }
    // Perishable stock from a lot is only on sale until the lot's best-before.
    const bestBefore = offer.stockLot?.bestBefore ? toIso(offer.stockLot.bestBefore) : null;
    if (bestBefore && dto.availableUntil !== undefined && (!until || until > bestBefore)) {
      throw new BadRequestException(`This stock is best before ${bestBefore}; it can be on sale until then at the latest.`);
    }

    const closing = dto.status === "CLOSED" && offer.status === "OPEN";
    if (dto.status === "CLOSED" && offer.status === "DRAFT") throw new BadRequestException("This produce isn't on the market yet.");
    // Adding a draft to the market, or reopening a closed offer.
    const reopening = dto.status === "OPEN" && offer.status !== "OPEN";
    if (reopening) {
      if (milli(quantity) <= milli(taken)) throw new BadRequestException("Nothing is left to offer. Raise the quantity to reopen it.");
      if (until && until < today()) throw new BadRequestException("The available-until day has passed. Change it to reopen the offer.");
    }

    // Who sees it: chosen when a draft goes on the market (everyone if not given), or changed later. Unticking a role
    // cancels that role's pending requests, since they can no longer see the offer.
    const visibleTo =
      reopening && offer.status === "DRAFT"
        ? normalizeVisibleTo(dto.visibleTo ?? MARKET_ROLES)
        : dto.visibleTo && offer.status !== "DRAFT"
          ? normalizeVisibleTo(dto.visibleTo)
          : undefined;
    if (dto.visibleTo && offer.status === "DRAFT" && !reopening) {
      throw new BadRequestException("Add it to the market first; then you can change who sees it.");
    }
    const dropped = visibleTo ? offer.visibleTo.filter((r) => !visibleTo.includes(r as (typeof visibleTo)[number])) : [];
    // An offer of a crop not yet harvested: whatever it promises must still fit the plan (see checkPlanOffer).
    const planId = offer.producePlanId;
    const checkPlan =
      !!planId &&
      !closing &&
      (reopening ||
        (offer.status !== "CLOSED" &&
          (milli(quantity) !== milli(offer.quantity.toNumber()) || from !== toIso(offer.availableFrom) || (!!dto.unit && dto.unit !== offer.unit))));

    await this.prisma.$transaction(async (tx) => {
      if (checkPlan) {
        await lockRow(tx, "produce_plans", planId!);
        await this.checkPlanOffer(tx, user, planId!, { offerId: id, unit: dto.unit ?? offer.unit, quantity, availableFrom: from });
      }
      if (closing) await this.sync.cancelPending(tx, id);
      if (dropped.length && !closing) {
        await tx.offerRequest.updateMany({
          where: { offerId: id, status: "PENDING", requester: { role: { in: dropped } } },
          data: { status: "CANCELLED", decidedAt: new Date() },
        });
      }
      await tx.produceOffer.update({
        where: { id },
        data: {
          ...(dto.product !== undefined ? { productName: dto.product } : {}),
          ...(dto.category !== undefined ? { category: dto.category || null } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
          ...(dto.unitPrice !== undefined ? { unitPrice: dto.unitPrice } : {}),
          ...(dto.location !== undefined ? { location: dto.location || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
          quantity,
          availableFrom: toDate(from),
          availableUntil: until ? toDate(until) : null,
          ...(closing ? { status: "CLOSED", autoClosed: false, closedAt: new Date() } : {}),
          ...(reopening ? { status: "OPEN", autoClosed: false, closedAt: null } : {}),
          ...(visibleTo ? { visibleTo } : {}),
        },
      });
      // Brings available in line with the new quantity (and closes it if nothing is left).
      await this.sync.syncOffer(tx, id);
    });
    return toOfferDto(await this.mine(user, id));
  }

  /**
   * Takes an offer off the market, back to a draft in My produce. Pending requests are cancelled; accepted deals and
   * what they took stay. It can be added to the market again later.
   */
  async removeFromMarket(user: User, id: string): Promise<void> {
    const offer = await this.mine(user, id);
    if (offer.status === "DRAFT") throw new BadRequestException("This produce isn't on the market.");
    await this.prisma.$transaction(async (tx) => {
      await this.sync.cancelPending(tx, id);
      await tx.produceOffer.update({
        where: { id },
        data: { status: "DRAFT", visibleTo: [], autoClosed: false, closedAt: null },
      });
    });
  }

  /** Only offers nothing was accepted from can be deleted; others are closed instead, keeping their deals' history. */
  async remove(user: User, id: string): Promise<void> {
    const offer = await this.mine(user, id);
    if (offer.requests.some((r) => r.status === "ACCEPTED")) {
      throw new BadRequestException("You've accepted requests on this offer. Close it instead.");
    }
    await this.prisma.$transaction(async (tx) => {
      await this.sync.cancelPending(tx, id);
      // Posted from a stock lot: its set-aside quantity goes back into the lot.
      await this.stockLots.returnFromOffer(tx, id, { deleteIfUnsold: false });
      await tx.produceOffer.delete({ where: { id } });
    });
  }

  // ---- Requests: requester (buyer or seller) ----

  async send(user: User, dto: SendOfferRequestDto): Promise<OfferRequestDto> {
    const offer = await this.prisma.produceOffer.findUnique({ where: { id: dto.offerId }, include: OFFER_INCLUDE });
    if (!offer || offer.userId === user.id || !offer.visibleTo.includes(user.role)) {
      throw new BadRequestException("This offer is no longer on the market.");
    }
    if (!(REQUESTABLE_FOR[user.role] ?? []).includes(posterRole(offer.user.role))) {
      throw new BadRequestException("You can't request this offer.");
    }
    if (offer.status !== "OPEN") throw new BadRequestException(offer.status === "DRAFT" ? "This offer isn't on the market." : "This offer is closed.");
    if (isExpired(offer)) throw new BadRequestException("This offer's available-until day has passed.");
    if (!isRealDate(dto.date)) throw new BadRequestException("Choose a valid delivery date.");
    const available = offer.available.toNumber();
    if (milli(dto.quantity) > milli(available)) {
      throw new BadRequestException(`The offer has ${available} ${offer.unit} available; request that much or less.`);
    }

    const target = await this.targetFor(user, offer, dto);

    const duplicate = await this.prisma.offerRequest.findFirst({
      where: { requesterId: user.id, offerId: offer.id, status: "PENDING", ...target.match },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("You already have a pending request on this offer for that. Withdraw it first to send a new one.");
    }

    const created = await this.createAndTell(user, {
        offerId: offer.id,
        requesterId: user.id,
        posterId: offer.userId,
        ...target.data,
        productName: offer.productName,
        unit: offer.unit,
        quantity: dto.quantity,
        unitPrice: offer.unitPrice,
        date: toDate(dto.date),
        notes: dto.notes || null,
    });
    return toRequestDto(created);
  }

  private createAndTell(requester: User, data: Prisma.OfferRequestUncheckedCreateInput) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.offerRequest.create({ data, include: OFFER_REQUEST_INCLUDE });
      const received = { type: "OFFER_REQUEST_RECEIVED", target: "REQUEST_RECEIVED" } as const;
      await notify(tx, { ...received, userId: row.posterId, targetId: row.id, actor: requester, ...factsOf(row) });
      return row;
    });
  }

  /**
   * What a request is for. Buyers: one of their demands. Sellers and suppliers: one of their orders, one of their stock
   * demands, or their own stock.
   */
  /**
   * Checks what a request in this unit would be for, like a request on an offer (also used for requests for land), and
   * returns the purpose fields to store.
   */
  async checkTarget(user: User, unit: string, dto: { orderId?: string; demandId?: string; portionId?: string; quantity: number }) {
    return (await this.targetFor(user, { unit }, dto)).data;
  }

  private async targetFor(user: User, offer: Pick<OfferRow, "unit">, dto: { orderId?: string; demandId?: string; portionId?: string; quantity: number }) {
    const d = dto as SendOfferRequestDto;
    if (user.role === "BUYER" || dto.demandId) return this.demandTarget(user, offer, d);
    return dto.orderId ? this.orderTarget(user, offer, d) : this.stockTarget(d);
  }

  /** A request against one of the requester's demands (and portion), in the offer's unit, up to what's still needed. */
  private async demandTarget(buyer: User, offer: Pick<OfferRow, "unit">, dto: SendOfferRequestDto) {
    if (dto.orderId) throw new BadRequestException("Choose a demand or an order, not both.");
    if (!dto.demandId) throw new BadRequestException("Choose which of your demands this is for.");
    const row = await this.prisma.demand.findFirst({ where: { id: dto.demandId, userId: buyer.id }, include: DEMAND_INCLUDE });
    if (!row) throw new BadRequestException("Choose one of your demands.");
    if (row.unit !== offer.unit) {
      throw new BadRequestException(`This offer is in ${offer.unit} but your demand is in ${row.unit}. Choose a demand in ${offer.unit}.`);
    }
    const demand = toDemandDto(row);
    let portion: (typeof demand.portions)[number] | undefined;
    if (demand.fulfillment === "PORTIONS") {
      if (!dto.portionId) throw new BadRequestException("Choose which portion of the demand this is for.");
      portion = demand.portions.find((p) => p.id === dto.portionId);
      if (!portion) throw new BadRequestException("Choose one of the demand's portions.");
    } else if (dto.portionId) {
      throw new BadRequestException("This demand isn't split into portions.");
    }
    const needed = notArrangedOf(demand, portion?.id ?? null);
    if (milli(dto.quantity) > milli(needed)) {
      throw new BadRequestException(
        `${portion ? "That portion" : "Your demand"} still needs ${needed} ${row.unit} from suppliers; request that much or less.`,
      );
    }
    return {
      match: { demandId: demand.id, portionId: portion?.id ?? null },
      data: { demandId: demand.id, portionId: portion?.id ?? null, portionDueDate: portion ? toDate(portion.dueDate) : null },
    };
  }

  /** A seller buying for their own stock: no order or demand, capped only by what the offer has available. */
  private stockTarget(dto: SendOfferRequestDto) {
    if (dto.demandId || dto.portionId) throw new BadRequestException("Request for one of your orders or your own stock, not a demand.");
    return { match: { forStock: true }, data: { forStock: true } };
  }

  /** A seller's request goes against one of their open orders, in the offer's unit, up to what no piece covers yet. */
  private async orderTarget(seller: User, offer: Pick<OfferRow, "unit">, dto: SendOfferRequestDto) {
    if (dto.demandId || dto.portionId) throw new BadRequestException("Request for one of your orders or your own stock, not a demand.");
    const order = await this.prisma.sellerOrder.findFirst({ where: { id: dto.orderId, sellerId: seller.id }, include: TARGET_ORDER_INCLUDE });
    if (!order) throw new BadRequestException("Choose one of your orders.");
    if (order.status !== "IN_PROGRESS" && order.status !== "READY") {
      throw new BadRequestException(`This order is ${order.status.toLowerCase()}; it can't take suppliers.`);
    }
    const terms = orderTerms(order);
    if (buyerProblemOf(terms)) {
      throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
    }
    if (terms.unit !== offer.unit) {
      throw new BadRequestException(
        `This offer is in ${offer.unit} but your order is in ${terms.unit}. Choose an order in ${offer.unit}.`,
      );
    }
    const open = unassignedOf(order);
    if (milli(dto.quantity) > milli(open)) {
      throw new BadRequestException(`Only ${open} ${terms.unit} of this order is left to assign; request that much or less.`);
    }
    return { match: { orderId: order.id }, data: { orderId: order.id } };
  }

  async listSent(user: User): Promise<OfferRequestDto[]> {
    const rows = await this.prisma.offerRequest.findMany({
      where: { requesterId: user.id },
      orderBy: { createdAt: "desc" },
      include: OFFER_REQUEST_INCLUDE,
    });
    return rows.map((r) => toRequestDto(r));
  }

  /**
   * The user's requests on a crop that failed or came in short, next delivery first, while there is still something to
   * do about them: not once the goods arrived or either side called the deal off.
   */
  async listAtRisk(user: User): Promise<OfferRequestDto[]> {
    const rows = await this.prisma.offerRequest.findMany({
      where: {
        requesterId: user.id,
        status: { in: ["PENDING", "ACCEPTED"] },
        offer: { producePlan: { status: { in: ["FAILED", "HARVESTED"] } } },
      },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      include: {
        ...OFFER_REQUEST_INCLUDE,
        supplyRequest: {
          select: { order: { select: { id: true, status: true } }, piece: { select: { status: true } }, supply: { select: { status: true } } },
        },
      },
    });
    return rows
      .filter((r) => r.status === "PENDING" || !isDealOver({ purpose: purposeOf(r), receivedAt: r.receivedAt, ...r.supplyRequest }))
      .map((r) => toRequestDto(r))
      .filter((r) => r.planRisk !== null);
  }

  async withdraw(user: User, id: string): Promise<OfferRequestDto> {
    return this.decide({ id, requesterId: user.id }, { status: "WITHDRAWN" });
  }

  /** Changes what a pending request is for (an order, a demand or stock), re-checking it like a new request. */
  async retarget(user: User, id: string, dto: RetargetOfferRequestDto): Promise<OfferRequestDto> {
    const req = await this.prisma.offerRequest.findFirst({ where: { id, requesterId: user.id } });
    if (!req) throw new NotFoundException("No such request of yours.");
    if (req.status !== "PENDING") throw new BadRequestException("Only pending requests can change what they're for.");
    if (!req.offerId) throw new BadRequestException("The offer is gone; withdraw this request instead.");
    const offer = await this.prisma.produceOffer.findUniqueOrThrow({ where: { id: req.offerId }, include: OFFER_INCLUDE });
    if (user.role !== "BUYER" && [dto.forStock, !!dto.orderId, !!dto.demandId].filter(Boolean).length !== 1) {
      throw new BadRequestException("Choose one of your orders, one of your stock demands, or your stock.");
    }
    const target = await this.targetFor(user, offer, {
      orderId: dto.orderId,
      demandId: dto.demandId,
      portionId: dto.portionId,
      quantity: req.quantity.toNumber(),
    });
    const updated = await this.prisma.offerRequest.update({
      where: { id },
      data: { orderId: null, demandId: null, portionId: null, portionDueDate: null, forStock: false, ...target.data },
      include: OFFER_REQUEST_INCLUDE,
    });
    return toRequestDto(updated);
  }

  /**
   * Links an accepted purchase for the seller's stock that hasn't been received yet to one of their orders (a confirmed
   * piece from the poster) or stock demands (a pending supply from them). It keeps holding its quantity on the offer.
   */
  async link(user: User, id: string, dto: LinkOfferRequestDto): Promise<OfferRequestDto> {
    if (!!dto.orderId === !!dto.demandId) throw new BadRequestException("Choose one of your orders or one of your demands.");
    return this.prisma.$transaction(async (tx) => {
      const req = await tx.offerRequest.findFirst({
        where: { id, requesterId: user.id },
        include: { poster: { select: { id: true, firstName: true, lastName: true, email: true } }, stockLot: { select: { id: true } } },
      });
      if (!req) throw new NotFoundException("No such request of yours.");
      if (req.status !== "ACCEPTED" || !req.forStock) {
        throw new BadRequestException("Only accepted purchases for your stock can be linked. Change a pending request instead.");
      }
      if (req.receivedAt || req.stockLot) throw new BadRequestException("It's already in your stock. Assign its batch to the order from stock instead.");
      if (req.stockOfferId) throw new BadRequestException("You listed this purchase on the market, so it can't be linked.");
      const { count } = await tx.offerRequest.updateMany({ where: { id, forStock: true, receivedAt: null }, data: { forStock: false } });
      if (count === 0) throw new ConflictException("This request changed meanwhile. Reload and try again.");
      const posterName = `${req.poster.firstName} ${req.poster.lastName}`.trim();

      if (dto.orderId) {
        const order = await tx.sellerOrder.findFirst({ where: { id: dto.orderId, sellerId: user.id }, include: TARGET_ORDER_INCLUDE });
        if (!order) throw new BadRequestException("Choose one of your orders.");
        if (order.status !== "IN_PROGRESS" && order.status !== "READY") throw new BadRequestException(`This order is ${order.status.toLowerCase()}; it can't take suppliers.`);
        const terms = orderTerms(order);
        if (buyerProblemOf(terms)) throw new BadRequestException("The buyer cancelled or removed this supply. Contact the buyer before sourcing more.");
        if (terms.unit !== req.unit) throw new BadRequestException(`That order is in ${terms.unit}. Choose an order in ${req.unit}.`);
        const open = unassignedOf(order);
        if (milli(req.quantity.toNumber()) > milli(open)) {
          throw new BadRequestException(`Only ${open} ${terms.unit} of this order is left to assign.`);
        }
        await tx.orderPiece.create({
          data: {
            orderId: order.id,
            supplierUserId: req.posterId,
            supplierName: posterName,
            quantity: req.quantity,
            unitPrice: req.unitPrice,
            date: req.date,
            notes: req.notes,
            status: "CONFIRMED",
          },
        });
        await tx.offerRequest.update({ where: { id }, data: { orderId: order.id } });
      } else {
        // The poster as one of the seller's traders, so the supply counts in their deals.
        const trader =
          (await tx.trader.findFirst({ where: { ownerId: user.id, userId: req.posterId }, select: { id: true } })) ??
          (await tx.trader.create({ data: { ownerId: user.id, userId: req.posterId, name: posterName, email: req.poster.email }, select: { id: true } }));
        await this.supplyDemand.createLinkedSupply(tx, user.id, {
          demandId: dto.demandId!,
          portionId: dto.portionId ?? null,
          supplierName: posterName,
          traderId: trader.id,
          date: req.date,
          quantity: req.quantity,
          unitPrice: req.unitPrice,
          notes: req.notes,
        });
        await tx.offerRequest.update({ where: { id }, data: { demandId: dto.demandId!, portionId: dto.portionId ?? null } });
      }
      return toRequestDto(await tx.offerRequest.findUniqueOrThrow({ where: { id }, include: OFFER_REQUEST_INCLUDE }));
    });
  }

  // ---- Requests: poster (seller or supplier) ----

  async listReceived(user: User, status?: "PENDING"): Promise<OfferRequestDto[]> {
    const rows = await this.prisma.offerRequest.findMany({
      where: { posterId: user.id, status },
      orderBy: { createdAt: "desc" },
      include: OFFER_REQUEST_INCLUDE,
    });
    return rows.map((r) => toRequestDto(r, true));
  }

  async reject(user: User, id: string, reason?: string): Promise<OfferRequestDto> {
    return this.decide({ id, posterId: user.id }, { status: "REJECTED", rejectReason: reason || null }, user);
  }

  /**
   * Turns the request into a deal: an accepted supply request from the poster to the requester, which adds a
   * PENDING supply and an order for the poster (buyer requests), or a confirmed piece on the seller's order. A
   * seller's stock request just takes the quantity; the seller can then list it as their own offer.
   * The offer's available quantity is taken in the same transaction, so two accepts can't oversell it.
   */
  async accept(user: User, id: string): Promise<OfferRequestDto> {
    await this.prisma.$transaction((tx) => this.acceptIn(tx, user, id));
    return toRequestDto(await this.prisma.offerRequest.findUniqueOrThrow({ where: { id }, include: OFFER_REQUEST_INCLUDE }), true);
  }

  /** accept, inside the caller's transaction (also used when accepting a request for land: see FarmLandsService). */
  async acceptIn(tx: Prisma.TransactionClient, user: User, id: string): Promise<void> {
    // Locked first (the offer, then the request: see lockRow), so a double-click, a racing withdraw or another
    // accept on the same offer sees the outcome of the other call: no double accept, no deadlock.
    const head = await tx.offerRequest.findFirst({ where: { id, posterId: user.id }, select: { offerId: true } });
    if (head?.offerId) await lockRow(tx, "produce_offers", head.offerId);
    await lockRow(tx, "offer_requests", id);
    const req = await tx.offerRequest.findFirst({
      where: { id, posterId: user.id },
      include: { offer: { include: { producePlan: { select: { status: true } } } }, requester: { select: { role: true } } },
    });
    if (!req) throw new NotFoundException("Offer request not found.");
    if (req.status !== "PENDING") throw new BadRequestException(`This request is already ${req.status.toLowerCase()}.`);
    const offer = req.offer;
    if (!offer) throw new BadRequestException("The offer was removed. Reject this request instead.");
    if (offer.status !== "OPEN") throw new BadRequestException("This offer is closed. Reopen it first, or reject the request.");
    // The request may have been sent while the offer was still fresh: what's past its end date (or a lot's
    // best-before, which the end date follows) can't be sold any more.
    if (isExpired(offer)) {
      throw new BadRequestException("This offer's available-until day has passed, so it can't be sold any more. Reject the request.");
    }
    if (!offer.visibleTo.includes(req.requester.role)) {
      throw new BadRequestException("You no longer show this offer to the requester. Reject the request instead.");
    }
    if (offer.producePlan && !isPreHarvest(offer.producePlan.status) && offer.producePlan.status !== "HARVESTED") {
      throw new BadRequestException("This crop failed, so its harvest can't be sold. Reject the request.");
    }

    const { count } = await tx.produceOffer.updateMany({
      where: { id: offer.id, status: "OPEN", available: { gte: req.quantity } },
      data: { available: { decrement: req.quantity }, taken: { increment: req.quantity } },
    });
    if (!count) {
      throw new BadRequestException(
        `Only ${offer.available.toNumber()} ${offer.unit} is left on this offer. Raise its quantity, or reject the request.`,
      );
    }

    const answer = { type: "REQUEST_ACCEPTED", target: "MY_REQUEST" } as const;
    await notify(tx, { ...answer, userId: req.requesterId, targetId: id, actor: user, ...factsOf(req) });

    // A seller buying for their own stock: the quantity is theirs now; there's no supply or order to create.
    if (req.forStock) {
      await tx.offerRequest.update({ where: { id }, data: { status: "ACCEPTED", decidedAt: new Date() } });
      await this.sync.syncOffer(tx, offer.id);
      return;
    }

    const deal = await this.dealFor(tx, req);
    const sr = await tx.supplyRequest.create({
      data: {
        sellerId: req.posterId,
        buyerId: req.requesterId,
        productName: req.productName,
        unit: req.unit,
        quantity: req.quantity,
        unitPrice: req.unitPrice,
        date: req.date,
        notes: req.notes,
        ...deal,
      },
      include: REQUEST_INCLUDE,
    });
    await this.supplyRequests.acceptLoaded(tx, sr, true);
    await tx.offerRequest.update({
      where: { id },
      data: { status: "ACCEPTED", supplyRequestId: sr.id, decidedAt: new Date() },
    });
    await this.sync.syncOffer(tx, offer.id);
  }

  /** Where the deal goes: the buyer's demand (period from the demand) or the seller's order (period from the order). */
  private async dealFor(tx: Prisma.TransactionClient, req: Prisma.OfferRequestGetPayload<object>) {
    if (req.orderId) {
      const order = await tx.sellerOrder.findUnique({ where: { id: req.orderId }, include: ORDER_TERMS_INCLUDE });
      if (!order) throw new BadRequestException("The seller's order no longer exists. Reject this request instead.");
      const terms = orderTerms(order);
      return { targetOrderId: req.orderId, period: terms.period, periodStart: terms.periodStart };
    }
    const demand = req.demandId
      ? await tx.demand.findUnique({ where: { id: req.demandId }, select: { period: true, periodStart: true } })
      : null;
    if (!demand) throw new BadRequestException("The buyer deleted that demand. Reject this request instead.");
    return {
      demandId: req.demandId,
      portionId: req.portionId,
      portionDueDate: req.portionDueDate,
      period: demand.period,
      periodStart: demand.periodStart,
    };
  }

  /** Moves one of the caller's PENDING requests to a final status. */
  private async decide(
    where: { id: string; requesterId?: string; posterId?: string },
    data: { status: "WITHDRAWN" | "REJECTED"; rejectReason?: string | null },
    rejecter?: User,
  ): Promise<OfferRequestDto> {
    const existing = await this.prisma.offerRequest.findFirst({ where, select: { status: true } });
    if (!existing) throw new NotFoundException("Offer request not found.");
    const row = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.offerRequest.updateMany({
        where: { ...where, status: "PENDING" },
        data: { ...data, decidedAt: new Date() },
      });
      if (!count) throw new BadRequestException(`This request is already ${existing.status.toLowerCase()}.`);
      const row = await tx.offerRequest.findUniqueOrThrow({ where: { id: where.id }, include: OFFER_REQUEST_INCLUDE });
      if (rejecter) {
        const answer = { type: "REQUEST_REJECTED", target: "MY_REQUEST", note: row.rejectReason } as const;
        await notify(tx, { ...answer, userId: row.requesterId, targetId: row.id, actor: rejecter, ...factsOf(row) });
      }
      return row;
    });
    return toRequestDto(row, !!where.posterId);
  }
}
