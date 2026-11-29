-- CreateEnum
CREATE TYPE "ConsumptionPeriod" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateTable
CREATE TABLE "consumption_records" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "period" "ConsumptionPeriod" NOT NULL,
    "period_start" DATE NOT NULL,
    "product" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unit" TEXT NOT NULL,
    "amount_spent" DECIMAL(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consumption_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "consumption_records_user_id_period_period_start_idx" ON "consumption_records"("user_id", "period", "period_start");

-- AddForeignKey
ALTER TABLE "consumption_records" ADD CONSTRAINT "consumption_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
