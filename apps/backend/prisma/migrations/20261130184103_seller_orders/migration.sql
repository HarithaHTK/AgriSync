-- CreateEnum
CREATE TYPE "SellerOrderStatus" AS ENUM ('IN_PROGRESS', 'READY', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "OrderPieceStatus" AS ENUM ('PENDING', 'CONFIRMED', 'RECEIVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "seller_orders" (
    "id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "status" "SellerOrderStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "notes" TEXT,
    "delivered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "seller_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_pieces" (
    "id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "supplier_phone" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2),
    "date" DATE NOT NULL,
    "notes" TEXT,
    "status" "OrderPieceStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "order_pieces_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "seller_orders_request_id_key" ON "seller_orders"("request_id");

-- CreateIndex
CREATE INDEX "seller_orders_seller_id_created_at_idx" ON "seller_orders"("seller_id", "created_at");

-- CreateIndex
CREATE INDEX "order_pieces_order_id_idx" ON "order_pieces"("order_id");

-- AddForeignKey
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seller_orders" ADD CONSTRAINT "seller_orders_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "supply_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_pieces" ADD CONSTRAINT "order_pieces_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "seller_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: every request accepted before orders existed gets an order.
INSERT INTO "seller_orders" ("id", "seller_id", "request_id", "status", "created_at", "updated_at")
SELECT gen_random_uuid(), r."seller_id", r."id", 'IN_PROGRESS', COALESCE(r."decided_at", r."created_at"), CURRENT_TIMESTAMP
FROM "supply_requests" r
WHERE r."status" = 'ACCEPTED';
