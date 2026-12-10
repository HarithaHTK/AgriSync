-- CreateEnum
CREATE TYPE "FarmLandStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "LandRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN', 'CANCELLED');

-- AlterTable
ALTER TABLE "produce_plans" ADD COLUMN     "farm_land_id" UUID;

-- CreateTable
CREATE TABLE "farm_lands" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "user_location_id" UUID,
    "area" DECIMAL(12,3) NOT NULL,
    "area_unit" TEXT NOT NULL,
    "soil_type" TEXT,
    "water_source" TEXT,
    "suitable_crops" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "available_from" DATE NOT NULL,
    "available_until" DATE,
    "notes" TEXT,
    "status" "FarmLandStatus" NOT NULL DEFAULT 'DRAFT',
    "visible_to" "Role"[] DEFAULT ARRAY['BUYER', 'SELLER', 'SUPPLIER']::"Role"[],
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "farm_lands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "land_requests" (
    "id" UUID NOT NULL,
    "land_id" UUID,
    "requester_id" UUID NOT NULL,
    "poster_id" UUID NOT NULL,
    "land_name" TEXT NOT NULL,
    "product" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "needed_by" DATE NOT NULL,
    "notes" TEXT,
    "demand_id" UUID,
    "portion_id" UUID,
    "portion_due_date" DATE,
    "order_id" UUID,
    "for_stock" BOOLEAN NOT NULL DEFAULT false,
    "status" "LandRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "decided_at" TIMESTAMPTZ(6),
    "produce_plan_id" UUID,
    "offer_request_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "land_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "farm_lands_user_id_idx" ON "farm_lands"("user_id");

-- CreateIndex
CREATE INDEX "farm_lands_status_idx" ON "farm_lands"("status");

-- CreateIndex
CREATE UNIQUE INDEX "land_requests_produce_plan_id_key" ON "land_requests"("produce_plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "land_requests_offer_request_id_key" ON "land_requests"("offer_request_id");

-- CreateIndex
CREATE INDEX "land_requests_land_id_status_idx" ON "land_requests"("land_id", "status");

-- CreateIndex
CREATE INDEX "land_requests_requester_id_created_at_idx" ON "land_requests"("requester_id", "created_at");

-- CreateIndex
CREATE INDEX "land_requests_poster_id_status_idx" ON "land_requests"("poster_id", "status");

-- CreateIndex
CREATE INDEX "produce_plans_farm_land_id_idx" ON "produce_plans"("farm_land_id");

-- AddForeignKey
ALTER TABLE "produce_plans" ADD CONSTRAINT "produce_plans_farm_land_id_fkey" FOREIGN KEY ("farm_land_id") REFERENCES "farm_lands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_lands" ADD CONSTRAINT "farm_lands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_lands" ADD CONSTRAINT "farm_lands_user_location_id_fkey" FOREIGN KEY ("user_location_id") REFERENCES "user_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "land_requests" ADD CONSTRAINT "land_requests_land_id_fkey" FOREIGN KEY ("land_id") REFERENCES "farm_lands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "land_requests" ADD CONSTRAINT "land_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "land_requests" ADD CONSTRAINT "land_requests_poster_id_fkey" FOREIGN KEY ("poster_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "land_requests" ADD CONSTRAINT "land_requests_produce_plan_id_fkey" FOREIGN KEY ("produce_plan_id") REFERENCES "produce_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "land_requests" ADD CONSTRAINT "land_requests_offer_request_id_fkey" FOREIGN KEY ("offer_request_id") REFERENCES "offer_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
