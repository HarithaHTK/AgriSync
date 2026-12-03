-- Extra stock: a lot's extra-from day (from then it can be sold on the market), market posts made from a lot
-- (the quantity is set aside as a MARKET release, linked to the offer).

-- AlterEnum
ALTER TYPE "StockReleaseKind" ADD VALUE 'MARKET';

-- AlterTable
ALTER TABLE "produce_offers" ADD COLUMN     "stock_lot_id" UUID;

-- AlterTable
ALTER TABLE "stock_lots" ADD COLUMN     "sell_from" DATE;

-- AlterTable
ALTER TABLE "stock_releases" ADD COLUMN     "offer_id" UUID;

-- CreateIndex
CREATE INDEX "produce_offers_stock_lot_id_idx" ON "produce_offers"("stock_lot_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_releases_offer_id_key" ON "stock_releases"("offer_id");

-- AddForeignKey
ALTER TABLE "produce_offers" ADD CONSTRAINT "produce_offers_stock_lot_id_fkey" FOREIGN KEY ("stock_lot_id") REFERENCES "stock_lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_releases" ADD CONSTRAINT "stock_releases_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "produce_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

