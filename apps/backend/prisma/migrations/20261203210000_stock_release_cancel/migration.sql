-- Cancelling a release from stock (e.g. released by mistake): the lots get their quantity back, and the release
-- and its lot releases are kept, marked cancelled.

-- AlterTable
ALTER TABLE "stock_releases" ADD COLUMN     "cancelled_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "stock_allocations" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMPTZ(6);

