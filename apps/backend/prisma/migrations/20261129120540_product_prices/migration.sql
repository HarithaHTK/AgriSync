-- CreateEnum
CREATE TYPE "PriceSource" AS ENUM ('CONSUMPTION', 'MANUAL');

-- CreateTable
CREATE TABLE "product_prices" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "unit" TEXT NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "source" "PriceSource" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "product_prices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "product_prices_user_id_date_idx" ON "product_prices"("user_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "product_prices_product_id_date_key" ON "product_prices"("product_id", "date");

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_prices" ADD CONSTRAINT "product_prices_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: one price per product per day from existing daily consumption
-- (total spent ÷ total quantity; unit from the latest record that day).
INSERT INTO "product_prices" ("id", "user_id", "product_id", "date", "unit", "unit_price", "source", "updated_at")
SELECT gen_random_uuid(), d."user_id", d."product_id", d."period_start", d."unit", d."unit_price", 'CONSUMPTION', CURRENT_TIMESTAMP
FROM (
    SELECT
        "user_id",
        "product_id",
        "period_start",
        (ARRAY_AGG("unit" ORDER BY "created_at" DESC))[1] AS "unit",
        ROUND(SUM("amount_spent") / SUM("quantity"), 2) AS "unit_price"
    FROM "consumption_records"
    WHERE "period" = 'DAILY' AND "product_id" IS NOT NULL
    GROUP BY "user_id", "product_id", "period_start"
    HAVING SUM("quantity") > 0
) d
ON CONFLICT ("product_id", "date") DO NOTHING;
