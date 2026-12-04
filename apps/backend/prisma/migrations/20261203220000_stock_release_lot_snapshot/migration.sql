-- Release lines keep a copy of their lot (code, supplier, stocked day) and outlive it: after a release is cancelled,
-- undoing the delivery may remove the lot, but the cancelled release plan stays complete.

-- DropForeignKey
ALTER TABLE "stock_releases" DROP CONSTRAINT "stock_releases_lot_id_fkey";

-- AlterTable
ALTER TABLE "stock_releases" ADD COLUMN     "lot_code" TEXT,
ADD COLUMN     "stocked_at" DATE,
ADD COLUMN     "supplier_name" TEXT,
ALTER COLUMN "lot_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "stock_releases" ADD CONSTRAINT "stock_releases_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "stock_lots"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill the copy for existing releases.
UPDATE "stock_releases" r SET "lot_code" = l."code", "supplier_name" = l."supplier_name", "stocked_at" = l."stocked_at"
FROM "stock_lots" l WHERE l."id" = r."lot_id";
