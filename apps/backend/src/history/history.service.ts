import { Injectable } from "@nestjs/common";
import { type ImportPreviewDto, type ImportResultDto, readImportCsv, toPreview } from "../common/import.js";
import { dealKey } from "../common/import-cells.js";
import { toDate, toIso } from "../consumption/consumption.rollup.js";
import type { User } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { lookupTraders, resolveTrader } from "../traders/trader-resolve.js";
import {
  checkHistoryRows,
  type ExistingDeals,
  type HistoryKind,
  ORDER_COLUMNS,
  ORDER_REQUIRED,
  REQUEST_COLUMNS,
  REQUEST_REQUIRED,
} from "./history-import.js";

/**
 * Uploads of past deals (Orders, My requests). The other side is identified by email: a registered user, or a
 * placeholder added to the uploader's traders. Everything saved is `imported`: read-only, shown only to the uploader
 * (the seller of a supply request, the requester of an offer request), and never part of anyone's live workflow.
 */
@Injectable()
export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  private async existing(user: User): Promise<ExistingDeals> {
    const [sold, bought] = await Promise.all([
      this.prisma.supplyRequest.findMany({
        where: { sellerId: user.id },
        select: { productName: true, date: true, quantity: true, unitPrice: true, buyer: { select: { email: true } } },
      }),
      this.prisma.offerRequest.findMany({
        where: { requesterId: user.id },
        select: { productName: true, date: true, quantity: true, unitPrice: true, poster: { select: { email: true } } },
      }),
    ]);
    const key = (email: string, r: { productName: string; date: Date; quantity: { toNumber(): number }; unitPrice: { toNumber(): number } }) =>
      dealKey(email, r.productName, toIso(r.date), r.quantity.toNumber(), r.unitPrice.toNumber());
    return { SELL: new Set(sold.map((r) => key(r.buyer.email, r))), BUY: new Set(bought.map((r) => key(r.poster.email, r))) };
  }

  private async check(kind: HistoryKind, user: User, csv: string) {
    const [columns, required] = kind === "orders" ? [ORDER_COLUMNS, ORDER_REQUIRED] : [REQUEST_COLUMNS, REQUEST_REQUIRED];
    const { rows, warnings } = readImportCsv(csv, columns, required);
    const [known, existing] = await Promise.all([lookupTraders(this.prisma, rows.map((r) => r.values.trader_email ?? "")), this.existing(user)]);
    return { columns, checked: checkHistoryRows(kind, rows, user, known, existing), warnings };
  }

  async preview(kind: HistoryKind, user: User, csv: string): Promise<ImportPreviewDto> {
    const { columns, checked, warnings } = await this.check(kind, user, csv);
    return toPreview(columns, checked, warnings);
  }

  async import(kind: HistoryKind, user: User, csv: string): Promise<ImportResultDto> {
    const { checked } = await this.check(kind, user, csv);
    const ok = checked.flatMap((c) => (c.ok ? [c.value] : []));
    await this.prisma.$transaction(
      async (tx) => {
        for (const v of ok) {
          const traderId = await resolveTrader(tx, user, v.trader);
          const date = toDate(v.date);
          const deal = {
            productName: v.product,
            unit: v.unit,
            quantity: v.quantity,
            unitPrice: v.unitPrice,
            date,
            notes: v.notes,
            status: v.status,
            rejectReason: v.rejectReason,
            decidedAt: date,
            createdAt: date,
            imported: true,
          };
          if (v.side === "SELL") {
            const request = await tx.supplyRequest.create({
              data: { ...deal, sellerId: user.id, buyerId: traderId, period: "DAILY", periodStart: date },
              select: { id: true },
            });
            if (v.orderStatus) {
              await tx.sellerOrder.create({
                data: {
                  sellerId: user.id,
                  requestId: request.id,
                  status: v.orderStatus,
                  deliveredAt: v.orderStatus === "DELIVERED" ? date : null,
                  createdAt: date,
                  imported: true,
                },
              });
            }
          } else {
            await tx.offerRequest.create({ data: { ...deal, requesterId: user.id, posterId: traderId, forStock: true } });
          }
        }
      },
      { timeout: 60_000 },
    );
    return { imported: ok.length, skipped: checked.length - ok.length };
  }
}
