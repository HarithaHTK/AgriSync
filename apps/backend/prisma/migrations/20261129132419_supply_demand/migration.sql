-- CreateEnum
CREATE TYPE "DemandFulfillment" AS ENUM ('AT_ONCE', 'PORTIONS');

-- CreateTable
CREATE TABLE "demands" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product" TEXT NOT NULL,
    "product_id" UUID,
    "period" "ConsumptionPeriod" NOT NULL,
    "period_start" DATE NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit" TEXT NOT NULL,
    "fulfillment" "DemandFulfillment" NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "demands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "demand_portions" (
    "id" UUID NOT NULL,
    "demand_id" UUID NOT NULL,
    "due_date" DATE NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "demand_portions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "supplies" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "demand_id" UUID NOT NULL,
    "portion_id" UUID,
    "supplier_name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit_price" DECIMAL(12,2),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "supplies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "demands_user_id_period_period_start_idx" ON "demands"("user_id", "period", "period_start");

-- CreateIndex
CREATE INDEX "demands_product_id_idx" ON "demands"("product_id");

-- CreateIndex
CREATE UNIQUE INDEX "demand_portions_demand_id_due_date_key" ON "demand_portions"("demand_id", "due_date");

-- CreateIndex
CREATE INDEX "supplies_user_id_date_idx" ON "supplies"("user_id", "date");

-- CreateIndex
CREATE INDEX "supplies_demand_id_idx" ON "supplies"("demand_id");

-- CreateIndex
CREATE INDEX "supplies_portion_id_idx" ON "supplies"("portion_id");

-- AddForeignKey
ALTER TABLE "demands" ADD CONSTRAINT "demands_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demands" ADD CONSTRAINT "demands_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "demand_portions" ADD CONSTRAINT "demand_portions_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_portion_id_fkey" FOREIGN KEY ("portion_id") REFERENCES "demand_portions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
