-- AlterTable
ALTER TABLE "offer_requests" ADD COLUMN     "for_stock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "stock_offer_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "offer_requests_stock_offer_id_key" ON "offer_requests"("stock_offer_id");

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_stock_offer_id_fkey" FOREIGN KEY ("stock_offer_id") REFERENCES "produce_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
