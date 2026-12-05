-- Seller stock: lots from a seller's received purchases (offer_request_id) and order pieces received into stock
-- (piece_id), so supply_id becomes optional; a purchase's received day; stock assigned to a seller's order (order_id).

-- AlterTable
ALTER TABLE "offer_requests" ADD COLUMN     "received_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "stock_lots" ADD COLUMN     "offer_request_id" UUID,
ADD COLUMN     "piece_id" UUID,
ALTER COLUMN "supply_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "stock_allocations" ADD COLUMN     "order_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_offer_request_id_key" ON "stock_lots"("offer_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_piece_id_key" ON "stock_lots"("piece_id");

-- CreateIndex
CREATE INDEX "stock_allocations_order_id_idx" ON "stock_allocations"("order_id");

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_offer_request_id_fkey" FOREIGN KEY ("offer_request_id") REFERENCES "offer_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "order_pieces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_allocations" ADD CONSTRAINT "stock_allocations_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "seller_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

