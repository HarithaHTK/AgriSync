-- Buyer stock lots: every delivered (SUPPLIED) supply becomes a traceable batch with a printable code,
-- a quality inspection record and a log of what was taken out of it. Releases from stock (allocations)
-- group the USED releases into a release plan.

-- CreateEnum
CREATE TYPE "StockQuality" AS ENUM ('EXCELLENT', 'GOOD', 'FAIR', 'POOR');

-- CreateEnum
CREATE TYPE "StockReleaseKind" AS ENUM ('USED', 'DISCARDED');

-- CreateTable
CREATE TABLE "stock_lots" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "supply_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "category_name" TEXT,
    "unit" TEXT NOT NULL,
    "supplier_name" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "remaining" DECIMAL(12,3) NOT NULL,
    "stocked_at" DATE NOT NULL,
    "quality" "StockQuality",
    "best_before" DATE,
    "inspected_by" TEXT,
    "inspected_at" TIMESTAMPTZ(6),
    "storage_location" TEXT,
    "temperature_c" DECIMAL(5,1),
    "moisture_pct" DECIMAL(5,1),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "stock_lots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_releases" (
    "id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "allocation_id" UUID,
    "position" INTEGER,
    "kind" "StockReleaseKind" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "remaining_after" DECIMAL(12,3),
    "quality" "StockQuality",
    "best_before" DATE,
    "reason" TEXT,
    "released_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_allocations" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "product_id" UUID,
    "product_name" TEXT NOT NULL,
    "category_name" TEXT,
    "unit" TEXT NOT NULL,
    "requested" DECIMAL(12,3) NOT NULL,
    "covered" DECIMAL(12,3) NOT NULL,
    "shortfall" DECIMAL(12,3) NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_code_key" ON "stock_lots"("code");

-- CreateIndex
CREATE UNIQUE INDEX "stock_lots_supply_id_key" ON "stock_lots"("supply_id");

-- CreateIndex
CREATE INDEX "stock_lots_user_id_product_id_idx" ON "stock_lots"("user_id", "product_id");

-- CreateIndex
CREATE INDEX "stock_releases_lot_id_idx" ON "stock_releases"("lot_id");

-- CreateIndex
CREATE INDEX "stock_releases_allocation_id_idx" ON "stock_releases"("allocation_id");

-- CreateIndex
CREATE UNIQUE INDEX "stock_allocations_code_key" ON "stock_allocations"("code");

-- CreateIndex
CREATE INDEX "stock_allocations_user_id_created_at_idx" ON "stock_allocations"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_supply_id_fkey" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_lots" ADD CONSTRAINT "stock_lots_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_releases" ADD CONSTRAINT "stock_releases_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_releases" ADD CONSTRAINT "stock_releases_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "stock_allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_allocations" ADD CONSTRAINT "stock_allocations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: supplies already delivered become lots awaiting inspection.
INSERT INTO "stock_lots" (
    "id", "code", "user_id", "supply_id", "product_id", "product_name", "category_name", "unit",
    "supplier_name", "quantity", "remaining", "stocked_at", "updated_at"
)
SELECT
    gen_random_uuid(),
    'LOT-' || to_char(s."date", 'YYMMDD') || '-' || upper(substr(md5(s."id"::text), 1, 6)),
    s."user_id", s."id", d."product_id", d."product", c."name", d."unit",
    s."supplier_name", s."quantity", s."quantity", s."date", CURRENT_TIMESTAMP
FROM "supplies" s
JOIN "demands" d ON d."id" = s."demand_id"
LEFT JOIN "products" p ON p."id" = d."product_id"
LEFT JOIN "product_categories" c ON c."id" = p."category_id"
WHERE s."status" = 'SUPPLIED';
