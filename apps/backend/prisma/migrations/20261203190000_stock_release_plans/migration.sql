-- Releases from stock: each release (allocation) groups its USED lot releases into a release plan, and each
-- release keeps its order in the plan, the lot's quality and best-before then, and what was left in the lot.

-- AlterTable
ALTER TABLE "stock_releases" ADD COLUMN     "allocation_id" UUID,
ADD COLUMN     "best_before" DATE,
ADD COLUMN     "position" INTEGER,
ADD COLUMN     "quality" "StockQuality",
ADD COLUMN     "remaining_after" DECIMAL(12,3);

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
CREATE UNIQUE INDEX "stock_allocations_code_key" ON "stock_allocations"("code");

-- CreateIndex
CREATE INDEX "stock_allocations_user_id_created_at_idx" ON "stock_allocations"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_releases_allocation_id_idx" ON "stock_releases"("allocation_id");

-- AddForeignKey
ALTER TABLE "stock_releases" ADD CONSTRAINT "stock_releases_allocation_id_fkey" FOREIGN KEY ("allocation_id") REFERENCES "stock_allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_allocations" ADD CONSTRAINT "stock_allocations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

