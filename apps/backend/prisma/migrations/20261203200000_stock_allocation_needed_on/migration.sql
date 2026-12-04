-- The day a release from stock is needed for (today, or a later day when planning ahead). Earlier releases
-- get the day they were made.

-- AlterTable
ALTER TABLE "stock_allocations" ADD COLUMN     "needed_on" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP;


UPDATE "stock_allocations" SET "needed_on" = "created_at"::date;
