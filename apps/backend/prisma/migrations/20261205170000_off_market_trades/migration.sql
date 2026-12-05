-- Off-market trading: orders a seller enters for one of their traders (seller_orders.request_id becomes optional and
-- the order carries its own terms), and trade requests (selling / buying) the seller tracks with their traders.

-- CreateEnum
CREATE TYPE "TradeDirection" AS ENUM ('SELL', 'BUY');

-- CreateEnum
CREATE TYPE "TradeRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- AlterTable
ALTER TABLE "seller_orders" ADD COLUMN     "date" DATE,
ADD COLUMN     "product_name" TEXT,
ADD COLUMN     "quantity" DECIMAL(12,3),
ADD COLUMN     "trader_id" UUID,
ADD COLUMN     "unit" TEXT,
ADD COLUMN     "unit_price" DECIMAL(12,2),
ALTER COLUMN "request_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "order_pieces" ADD COLUMN     "trader_id" UUID;

-- AlterTable
ALTER TABLE "stock_lots" ADD COLUMN     "trade_request_id" UUID;

-- CreateTable
CREATE TABLE "trade_requests" (
    "id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "trader_id" UUID NOT NULL,
    "direction" "TradeDirection" NOT NULL,
    "product" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2),
    "date" DATE NOT NULL,
    "notes" TEXT,
    "status" "TradeRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "for_stock" BOOLEAN NOT NULL DEFAULT false,
    "target_order_id" UUID,
    "order_id" UUID,
    "piece_id" UUID,
    "received_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trade_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "trade_requests_order_id_key" ON "trade_requests"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "trade_requests_piece_id_key" ON "trade_requests"("piece_id");

-- CreateIndex
CREATE INDEX "trade_requests_seller_id_direction_created_at_idx" ON "trade_requests"("seller_id", "direction", "created_at");

-- CreateIndex
CREATE INDEX "trade_requests_trader_id_idx" ON "trade_requests"("trader_id");

-- CreateIndex
CREATE INDEX "trade_requests_target_order_id_idx" ON "trade_requests"("target_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_trade_request_id_key" ON "stock_lots"("trade_request_id");

-- AddForeignKey
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_trader_id_fkey" FOREIGN KEY ("trader_id") REFERENCES "traders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_pieces" ADD CONSTRAINT "order_pieces_trader_id_fkey" FOREIGN KEY ("trader_id") REFERENCES "traders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_trade_request_id_fkey" FOREIGN KEY ("trade_request_id") REFERENCES "trade_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_trader_id_fkey" FOREIGN KEY ("trader_id") REFERENCES "traders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_target_order_id_fkey" FOREIGN KEY ("target_order_id") REFERENCES "seller_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "seller_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "order_pieces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

