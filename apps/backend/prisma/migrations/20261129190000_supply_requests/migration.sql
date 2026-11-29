-- CreateEnum
CREATE TYPE "SupplyRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED');

-- CreateTable
CREATE TABLE "supply_requests" (
    "id" UUID NOT NULL,
    "seller_id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "post_id" UUID,
    "demand_id" UUID,
    "portion_id" UUID,
    "portion_due_date" DATE,
    "product" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "period" "ConsumptionPeriod" NOT NULL,
    "period_start" DATE NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "date" DATE NOT NULL,
    "notes" TEXT,
    "status" "SupplyRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "supply_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "supply_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "supply_requests_supply_id_key" ON "supply_requests"("supply_id");

-- CreateIndex
CREATE INDEX "supply_requests_buyer_id_status_idx" ON "supply_requests"("buyer_id", "status");

-- CreateIndex
CREATE INDEX "supply_requests_seller_id_created_at_idx" ON "supply_requests"("seller_id", "created_at");

-- CreateIndex
CREATE INDEX "supply_requests_demand_id_idx" ON "supply_requests"("demand_id");

-- CreateIndex
CREATE INDEX "supply_requests_post_id_idx" ON "supply_requests"("post_id");

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_portion_id_fkey" FOREIGN KEY ("portion_id") REFERENCES "demand_portions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_supply_id_fkey" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

