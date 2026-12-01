-- CreateEnum
CREATE TYPE "ProduceOfferStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "OfferRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED');

-- CreateTable
CREATE TABLE "produce_offers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product" TEXT NOT NULL,
    "category" TEXT,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "available_from" DATE NOT NULL,
    "available_until" DATE,
    "location" TEXT,
    "notes" TEXT,
    "taken" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "available" DECIMAL(12,3) NOT NULL,
    "status" "ProduceOfferStatus" NOT NULL DEFAULT 'OPEN',
    "auto_closed" BOOLEAN NOT NULL DEFAULT false,
    "closed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "produce_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offer_requests" (
    "id" UUID NOT NULL,
    "offer_id" UUID,
    "requester_id" UUID NOT NULL,
    "poster_id" UUID NOT NULL,
    "demand_id" UUID,
    "portion_id" UUID,
    "portion_due_date" DATE,
    "order_id" UUID,
    "product" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,
    "notes" TEXT,
    "status" "OfferRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "supply_request_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "offer_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "produce_offers_status_updated_at_idx" ON "produce_offers"("status", "updated_at");

-- CreateIndex
CREATE INDEX "produce_offers_user_id_idx" ON "produce_offers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "offer_requests_supply_request_id_key" ON "offer_requests"("supply_request_id");

-- CreateIndex
CREATE INDEX "offer_requests_offer_id_status_idx" ON "offer_requests"("offer_id", "status");

-- CreateIndex
CREATE INDEX "offer_requests_requester_id_created_at_idx" ON "offer_requests"("requester_id", "created_at");

-- CreateIndex
CREATE INDEX "offer_requests_poster_id_status_idx" ON "offer_requests"("poster_id", "status");

-- CreateIndex
CREATE INDEX "offer_requests_demand_id_idx" ON "offer_requests"("demand_id");

-- CreateIndex
CREATE INDEX "offer_requests_order_id_idx" ON "offer_requests"("order_id");

-- AddForeignKey
ALTER TABLE "produce_offers" ADD CONSTRAINT "produce_offers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_offer_id_fkey" FOREIGN KEY ("offer_id") REFERENCES "produce_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_poster_id_fkey" FOREIGN KEY ("poster_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_portion_id_fkey" FOREIGN KEY ("portion_id") REFERENCES "demand_portions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "seller_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offer_requests" ADD CONSTRAINT "offer_requests_supply_request_id_fkey" FOREIGN KEY ("supply_request_id") REFERENCES "supply_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
