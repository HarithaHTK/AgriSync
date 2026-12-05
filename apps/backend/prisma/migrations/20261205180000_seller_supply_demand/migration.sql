-- Seller supply & demand: off-market buying requests can be for one of the seller's stock demands (demand_id,
-- portion_id) and become a supply on it (supply_id); supplies remember the trader they came from.

-- AlterTable
ALTER TABLE "supplies" ADD COLUMN     "trader_id" UUID;

-- AlterTable
ALTER TABLE "trade_requests" ADD COLUMN     "demand_id" UUID,
ADD COLUMN     "portion_id" UUID,
ADD COLUMN     "supply_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "trade_requests_supply_id_key" ON "trade_requests"("supply_id");

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_trader_id_fkey" FOREIGN KEY ("trader_id") REFERENCES "traders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_portion_id_fkey" FOREIGN KEY ("portion_id") REFERENCES "demand_portions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_requests" ADD CONSTRAINT "trade_requests_supply_id_fkey" FOREIGN KEY ("supply_id") REFERENCES "supplies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

