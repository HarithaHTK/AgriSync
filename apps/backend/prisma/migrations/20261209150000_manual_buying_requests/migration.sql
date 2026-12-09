-- AlterEnum
ALTER TYPE "TradeRequestStatus" ADD VALUE 'CANCELLED';

-- AlterTable
ALTER TABLE "trade_requests" ADD COLUMN     "from_supply" BOOLEAN NOT NULL DEFAULT false;

