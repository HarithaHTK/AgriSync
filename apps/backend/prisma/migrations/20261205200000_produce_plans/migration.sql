-- Supplier produce plans: what a supplier expects to grow over a period. A plan can go on the market before it's
-- harvested (produce_offers.produce_plan_id) and becomes a stock lot when harvested (stock_lots.produce_plan_id).

-- CreateEnum
CREATE TYPE "ProducePlanStatus" AS ENUM ('PLANNED', 'PLANTED', 'GROWING', 'HARVESTED', 'FAILED');

-- AlterTable
ALTER TABLE "produce_offers" ADD COLUMN     "produce_plan_id" UUID;

-- AlterTable
ALTER TABLE "stock_lots" ADD COLUMN     "produce_plan_id" UUID;

-- CreateTable
CREATE TABLE "produce_plans" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "category_name" TEXT,
    "unit" TEXT NOT NULL,
    "expected_quantity" DECIMAL(12,3) NOT NULL,
    "planting_date" DATE,
    "harvest_from" DATE NOT NULL,
    "harvest_until" DATE,
    "location" TEXT,
    "notes" TEXT,
    "status" "ProducePlanStatus" NOT NULL DEFAULT 'PLANNED',
    "status_note" TEXT,
    "status_updated_at" TIMESTAMPTZ(6),
    "harvested_quantity" DECIMAL(12,3),
    "harvested_at" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "produce_plans_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "produce_plans_user_id_status_idx" ON "produce_plans"("user_id", "status");

-- CreateIndex
CREATE INDEX "produce_plans_product_id_idx" ON "produce_plans"("product_id");

-- CreateIndex
CREATE INDEX "produce_offers_produce_plan_id_idx" ON "produce_offers"("produce_plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_produce_plan_id_key" ON "stock_lots"("produce_plan_id");

-- AddForeignKey
ALTER TABLE "produce_offers" ADD CONSTRAINT "produce_offers_produce_plan_id_fkey" FOREIGN KEY ("produce_plan_id") REFERENCES "produce_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_produce_plan_id_fkey" FOREIGN KEY ("produce_plan_id") REFERENCES "produce_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_plans" ADD CONSTRAINT "produce_plans_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_plans" ADD CONSTRAINT "produce_plans_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

