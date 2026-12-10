import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma, User } from "../generated/prisma/client.js";
import { normalizeVisibleTo } from "../common/visible-to.js";
import { lockRow } from "../common/lock.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import { factsOf, notify } from "../notifications/notify.js";
import { purposeOf } from "../offers/deal-over.js";
import { OffersService } from "../offers/offers.service.js";
import { planRiskOf } from "../produce-plans/plan-capacity.js";
import { ProducePlansService } from "../produce-plans/produce-plans.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { milli } from "../supply-demand/demand.mapper.js";
import { isRealDate } from "../supply-requests/supply-requests.service.js";
import type {
  AcceptLandRequestDto,
  CreateFarmLandDto,
  FarmLandDto,
  LandRequestDto,
  SendLandRequestDto,
  UpdateFarmLandDto,
} from "./dto/farm-land.dto.js";

const PARTY = { select: { firstName: true, lastName: true, role: true } } as const;

const LAND_INCLUDE = {
  user: PARTY,
  userLocation: { select: { district: true } },
} as const satisfies Prisma.FarmLandInclude;

const MINE_INCLUDE = {
  ...LAND_INCLUDE,
  plans: {
    orderBy: { harvestFrom: "asc" },
    select: { id: true, productName: true, unit: true, expectedQuantity: true, status: true, harvestFrom: true },
  },
  requests: { where: { status: "PENDING" }, select: { id: true } },
} as const satisfies Prisma.FarmLandInclude;

type LandRow = Prisma.FarmLandGetPayload<{ include: typeof LAND_INCLUDE }>;
type MineRow = Prisma.FarmLandGetPayload<{ include: typeof MINE_INCLUDE }>;

const REQUEST_INCLUDE = {
  requester: PARTY,
  poster: PARTY,
  producePlan: {
    select: { status: true, harvestFrom: true, harvestedQuantity: true, offers: { select: { taken: true } } },
  },
  offerRequest: { select: { supplyRequest: { select: { order: { select: { id: true } } } } } },
} as const satisfies Prisma.LandRequestInclude;
type RequestRow = Prisma.LandRequestGetPayload<{ include: typeof REQUEST_INCLUDE }>;

const today = () => toIso(new Date());
const party = (u: { firstName: string; lastName: string }) => ({ firstName: u.firstName, lastName: u.lastName });
const partyRole = (role: User["role"]) => (role === "SUPPLIER" ? "SUPPLIER" : role === "SELLER" ? "SELLER" : "BUYER");
const isPast = (l: { availableUntil: Date | null }) => !!l.availableUntil && toIso(l.availableUntil) < today();

function toLandDto(l: LandRow | MineRow): FarmLandDto {
  return {
    id: l.id,
    posterId: l.userId,
    postedBy: party(l.user),
    name: l.name,
    location: l.location,
    userLocationId: l.userLocationId,
    district: l.userLocation?.district ?? null,
    area: l.area.toNumber(),
    areaUnit: l.areaUnit,
    soilType: l.soilType,
    waterSource: l.waterSource,
    suitableCrops: l.suitableCrops,
    availableFrom: toIso(l.availableFrom),
    availableUntil: l.availableUntil ? toIso(l.availableUntil) : null,
    notes: l.notes,
    status: l.status,
    visibleTo: normalizeVisibleTo(l.visibleTo),
    pendingRequests: "requests" in l ? l.requests.length : 0,
    plans:
      "plans" in l
        ? l.plans.map((p) => ({
            id: p.id,
            product: p.productName,
            unit: p.unit,
            expectedQuantity: p.expectedQuantity.toNumber(),
            status: p.status,
            harvestFrom: toIso(p.harvestFrom),
          }))
        : [],
    createdAt: l.createdAt.toISOString(),
    updatedAt: l.updatedAt.toISOString(),
  };
}

function toRequestDto(r: RequestRow): LandRequestDto {
  const plan = r.producePlan;
  return {
    id: r.id,
    status: r.status,
    landId: r.landId,
    landName: r.landName,
    requesterId: r.requesterId,
    requester: party(r.requester),
    requesterRole: partyRole(r.requester.role),
    poster: party(r.poster),
    product: r.productName,
    unit: r.unit,
    quantity: r.quantity.toNumber(),
    unitPrice: r.unitPrice.toNumber(),
    neededBy: toIso(r.neededBy),
    notes: r.notes,
    purpose: purposeOf(r),
    demandId: r.demandId,
    portionId: r.portionId,
    orderId: r.orderId,
    rejectReason: r.rejectReason,
    producePlanId: r.producePlanId,
    planStatus: plan?.status ?? null,
    harvestFrom: plan ? toIso(plan.harvestFrom) : null,
    offerRequestId: r.offerRequestId,
    dealOrderId: r.offerRequest?.supplyRequest?.order?.id ?? null,
    planRisk: r.status === "ACCEPTED" && plan ? planRiskOf(plan, plan.offers) : null,
    decidedAt: r.decidedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

function checkDates(from: string, until: string | null | undefined) {
  if (!isRealDate(from)) throw new BadRequestException("Choose a valid available-from date.");
  if (until == null) return;
  if (!isRealDate(until)) throw new BadRequestException("Choose a valid available-until date.");
  if (until < from) throw new BadRequestException("Available until can't be before available from.");
}

/**
 * Land for crops: a farmer lists empty land with what it suits; others request a crop on it. Accepting a request plans
 * the crop on the land and makes the same deal as an accepted request on a pre-harvest offer: a plan offer for the
 * requested quantity, shown only to the requester's role, with the request accepted on it (OffersService.acceptIn).
 * From then on it's the pre-harvest flow (status updates, harvest into a lot, D3 risk). See D19.
 */
@Injectable()
export class FarmLandsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly offers: OffersService,
    private readonly plans: ProducePlansService,
  ) {}

  // ---- Lands ----

  /** The market: open land others posted for the caller's role, still available. */
  async listMarket(user: User): Promise<FarmLandDto[]> {
    const rows = await this.prisma.farmLand.findMany({
      where: { userId: { not: user.id }, visibleTo: { has: user.role }, status: "OPEN" },
      orderBy: [{ availableFrom: "asc" }, { updatedAt: "desc" }],
      include: LAND_INCLUDE,
    });
    return rows.filter((l) => !isPast(l)).map(toLandDto);
  }

  async listMine(user: User): Promise<FarmLandDto[]> {
    const rows = await this.prisma.farmLand.findMany({
      where: { userId: user.id },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: MINE_INCLUDE,
    });
    return rows.map(toLandDto);
  }

  private async mine(user: User, id: string): Promise<MineRow> {
    const row = await this.prisma.farmLand.findFirst({ where: { id, userId: user.id }, include: MINE_INCLUDE });
    if (!row) throw new NotFoundException("Land not found.");
    return row;
  }

  private async checkLocation(user: User, id: string | null | undefined) {
    if (!id) return;
    const found = await this.prisma.userLocation.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!found) throw new BadRequestException("Choose one of your saved locations.");
  }

  async create(user: User, dto: CreateFarmLandDto): Promise<FarmLandDto> {
    checkDates(dto.availableFrom, dto.availableUntil);
    await this.checkLocation(user, dto.userLocationId);
    const row = await this.prisma.farmLand.create({
      data: {
        userId: user.id,
        name: dto.name,
        location: dto.location,
        userLocationId: dto.userLocationId ?? null,
        area: dto.area,
        areaUnit: dto.areaUnit,
        soilType: dto.soilType || null,
        waterSource: dto.waterSource || null,
        suitableCrops: dto.suitableCrops,
        availableFrom: toDate(dto.availableFrom),
        availableUntil: dto.availableUntil ? toDate(dto.availableUntil) : null,
        notes: dto.notes || null,
        // Saved to My produce first; the farmer puts it on the market (PATCH status OPEN) when ready.
        status: "DRAFT",
      },
      include: MINE_INCLUDE,
    });
    return toLandDto(row);
  }

  async update(user: User, id: string, dto: UpdateFarmLandDto): Promise<FarmLandDto> {
    const land = await this.mine(user, id);
    const from = dto.availableFrom ?? toIso(land.availableFrom);
    const until = dto.availableUntil !== undefined ? dto.availableUntil : land.availableUntil ? toIso(land.availableUntil) : null;
    checkDates(from, until);
    if (dto.userLocationId !== undefined) await this.checkLocation(user, dto.userLocationId);
    if (dto.status === "OPEN" && until && until < today()) {
      throw new BadRequestException("This land's available-until day has passed. Change it before putting the land on the market.");
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.farmLand.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name } : {}),
          ...(dto.location !== undefined ? { location: dto.location } : {}),
          ...(dto.userLocationId !== undefined ? { userLocationId: dto.userLocationId || null } : {}),
          ...(dto.area !== undefined ? { area: dto.area } : {}),
          ...(dto.areaUnit !== undefined ? { areaUnit: dto.areaUnit } : {}),
          ...(dto.soilType !== undefined ? { soilType: dto.soilType || null } : {}),
          ...(dto.waterSource !== undefined ? { waterSource: dto.waterSource || null } : {}),
          ...(dto.suitableCrops !== undefined ? { suitableCrops: dto.suitableCrops } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          ...(dto.visibleTo !== undefined ? { visibleTo: normalizeVisibleTo(dto.visibleTo) } : {}),
          availableFrom: toDate(from),
          availableUntil: until ? toDate(until) : null,
        },
      });
      if (dto.status === "CLOSED") await this.cancelPending(tx, user, id, "The land was taken off the market.");
    });
    return toLandDto(await this.mine(user, id));
  }

  /** Only land no one has requested; otherwise close it, so requesters keep their history. */
  async remove(user: User, id: string): Promise<void> {
    await this.mine(user, id);
    const requested = await this.prisma.landRequest.count({ where: { landId: id } });
    if (requested) throw new BadRequestException("Someone has requested this land. Take it off the market instead.");
    await this.prisma.farmLand.delete({ where: { id } });
  }

  /** Cancels the land's pending requests and tells the requesters. */
  private async cancelPending(tx: Prisma.TransactionClient, farmer: User, landId: string, note: string) {
    const pending = await tx.landRequest.findMany({ where: { landId, status: "PENDING" } });
    if (!pending.length) return;
    await tx.landRequest.updateMany({
      where: { id: { in: pending.map((r) => r.id) }, status: "PENDING" },
      data: { status: "CANCELLED", decidedAt: new Date() },
    });
    await notify(
      tx,
      ...pending.map((r) => ({
        type: "REQUEST_CLOSED" as const,
        userId: r.requesterId,
        actor: farmer,
        note,
        ...factsOf({ ...r, date: r.neededBy }),
      })),
    );
  }

  // ---- Requests: requester ----

  async send(user: User, dto: SendLandRequestDto): Promise<LandRequestDto> {
    const land = await this.prisma.farmLand.findUnique({ where: { id: dto.landId } });
    if (!land || land.userId === user.id || !land.visibleTo.includes(user.role)) {
      throw new BadRequestException("This land is no longer on the market.");
    }
    if (land.status !== "OPEN") throw new BadRequestException(land.status === "DRAFT" ? "This land isn't on the market." : "This land is off the market.");
    if (isPast(land)) throw new BadRequestException("This land's available-until day has passed.");
    if (!isRealDate(dto.neededBy)) throw new BadRequestException("Choose a valid needed-by date.");
    if (dto.neededBy < today()) throw new BadRequestException("The needed-by day can't be in the past.");
    if (dto.neededBy < toIso(land.availableFrom)) {
      throw new BadRequestException(`This land is free from ${toIso(land.availableFrom)}; the harvest can't be needed before then.`);
    }

    // The same rules as a request on an offer: a buyer's demand, a seller's order, or their own stock.
    const target = await this.offers.checkTarget(user, dto.unit, {
      demandId: dto.demandId,
      portionId: dto.portionId,
      orderId: dto.orderId,
      quantity: dto.quantity,
    });

    const duplicate = await this.prisma.landRequest.findFirst({
      where: { landId: land.id, requesterId: user.id, status: "PENDING", productName: { equals: dto.product, mode: "insensitive" } },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("You already have a pending request for this crop on this land. Withdraw it first to send a new one.");
    }

    const row = await this.prisma.$transaction(async (tx) => {
      const created = await tx.landRequest.create({
        data: {
          landId: land.id,
          landName: land.name,
          requesterId: user.id,
          posterId: land.userId,
          productName: dto.product,
          unit: dto.unit,
          quantity: dto.quantity,
          unitPrice: dto.unitPrice,
          neededBy: toDate(dto.neededBy),
          notes: dto.notes || null,
          demandId: null,
          portionId: null,
          portionDueDate: null,
          orderId: null,
          forStock: false,
          ...target,
        },
        include: REQUEST_INCLUDE,
      });
      await notify(tx, {
        type: "OFFER_REQUEST_RECEIVED",
        userId: land.userId,
        actor: user,
        note: `For your land "${land.name}".`,
        ...factsOf({ ...created, date: created.neededBy }),
      });
      return created;
    });
    return toRequestDto(row);
  }

  async listSent(user: User): Promise<LandRequestDto[]> {
    const rows = await this.prisma.landRequest.findMany({
      where: { requesterId: user.id },
      orderBy: { createdAt: "desc" },
      include: REQUEST_INCLUDE,
    });
    return rows.map(toRequestDto);
  }

  async withdraw(user: User, id: string): Promise<LandRequestDto> {
    const { count } = await this.prisma.landRequest.updateMany({
      where: { id, requesterId: user.id, status: "PENDING" },
      data: { status: "WITHDRAWN", decidedAt: new Date() },
    });
    if (!count) await this.notPending({ id, requesterId: user.id });
    return this.one(id);
  }

  // ---- Requests: farmer ----

  async listReceived(user: User, status?: "PENDING"): Promise<LandRequestDto[]> {
    const rows = await this.prisma.landRequest.findMany({
      where: { posterId: user.id, status },
      orderBy: { createdAt: "desc" },
      include: REQUEST_INCLUDE,
    });
    return rows.map(toRequestDto);
  }

  async reject(user: User, id: string, reason?: string): Promise<LandRequestDto> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.landRequest.updateMany({
        where: { id, posterId: user.id, status: "PENDING" },
        data: { status: "REJECTED", rejectReason: reason || null, decidedAt: new Date() },
      });
      if (!count) await this.notPending({ id, posterId: user.id });
      const r = await tx.landRequest.findUniqueOrThrow({ where: { id } });
      await notify(tx, {
        type: "REQUEST_REJECTED",
        userId: r.requesterId,
        actor: user,
        note: reason || null,
        ...factsOf({ ...r, date: r.neededBy }),
      });
    });
    return this.one(id);
  }

  /**
   * Plans the crop on the land and makes the deal, in one transaction: the plan, an offer of it for the requested
   * quantity (shown only to the requester's role), and the request accepted on that offer, which creates the supply,
   * order or piece like any pre-harvest deal. The land stays on the market for other crops.
   */
  async accept(user: User, id: string, dto: AcceptLandRequestDto): Promise<LandRequestDto> {
    await this.prisma.$transaction(async (tx) => {
      // Locked first (land request → plan → offer → offer request), so a double-click or a racing withdraw can't
      // make two plans.
      await lockRow(tx, "land_requests", id);
      const req = await tx.landRequest.findFirst({
        where: { id, posterId: user.id },
        include: { land: true, requester: { select: { role: true } } },
      });
      if (!req) throw new NotFoundException("Land request not found.");
      if (req.status !== "PENDING") throw new BadRequestException(`This request is already ${req.status.toLowerCase()}.`);
      const land = req.land;
      if (!land) throw new BadRequestException("The land was removed. Reject this request instead.");
      if (land.status !== "OPEN") throw new BadRequestException("This land is off the market. Put it back on the market first, or reject the request.");

      const quantity = req.quantity.toNumber();
      const expected = dto.expectedQuantity ?? quantity;
      if (milli(expected) < milli(quantity)) {
        throw new BadRequestException(`They asked for ${quantity} ${req.unit}; expect to harvest at least that much.`);
      }
      const startsOn = dto.plantingDate ?? dto.harvestFrom;
      if (startsOn < toIso(land.availableFrom)) {
        throw new BadRequestException(`This land is free from ${toIso(land.availableFrom)}; the crop can't start before then.`);
      }

      const plan = await this.plans.createIn(
        tx,
        user,
        {
          product: req.productName,
          unit: req.unit,
          expectedQuantity: expected,
          plantingDate: dto.plantingDate ?? null,
          harvestFrom: dto.harvestFrom,
          harvestUntil: dto.harvestUntil ?? null,
          location: land.location.slice(0, 100),
          notes: `Grown on ${land.name} on request.`,
        },
        land.id,
      );
      const offer = await tx.produceOffer.create({
        data: {
          userId: user.id,
          productName: req.productName,
          category: plan.categoryName,
          unit: req.unit,
          quantity: req.quantity,
          unitPrice: req.unitPrice,
          availableFrom: plan.harvestFrom,
          location: land.location,
          notes: req.notes,
          producePlanId: plan.id,
          available: req.quantity,
          status: "OPEN",
          visibleTo: [req.requester.role],
        },
      });
      const harvestFrom = toIso(plan.harvestFrom);
      const date = toIso(req.neededBy) > harvestFrom ? req.neededBy : plan.harvestFrom;
      const offerRequest = await tx.offerRequest.create({
        data: {
          offerId: offer.id,
          requesterId: req.requesterId,
          posterId: user.id,
          demandId: req.demandId,
          portionId: req.portionId,
          portionDueDate: req.portionDueDate,
          orderId: req.orderId,
          forStock: req.forStock,
          productName: req.productName,
          unit: req.unit,
          quantity: req.quantity,
          unitPrice: req.unitPrice,
          date,
          notes: req.notes,
        },
      });
      // The deal, exactly as when a request on a pre-harvest offer is accepted (it also tells the requester).
      await this.offers.acceptIn(tx, user, offerRequest.id);
      await tx.landRequest.update({
        where: { id },
        data: { status: "ACCEPTED", decidedAt: new Date(), producePlanId: plan.id, offerRequestId: offerRequest.id },
      });
    });
    return this.one(id);
  }

  private async one(id: string): Promise<LandRequestDto> {
    return toRequestDto(await this.prisma.landRequest.findUniqueOrThrow({ where: { id }, include: REQUEST_INCLUDE }));
  }

  private async notPending(where: { id: string; requesterId?: string; posterId?: string }): Promise<never> {
    const row = await this.prisma.landRequest.findFirst({ where, select: { status: true } });
    if (!row) throw new NotFoundException("Land request not found.");
    throw new BadRequestException(`This request is already ${row.status.toLowerCase()}.`);
  }
}
