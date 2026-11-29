-- CreateEnum
CREATE TYPE "SupplyStatus" AS ENUM ('PENDING', 'AGREED', 'SUPPLIED', 'CANCELLED');

-- AlterTable
ALTER TABLE "supplies" ADD COLUMN     "consumption_record_id" UUID,
ADD COLUMN     "status" "SupplyStatus" NOT NULL DEFAULT 'PENDING';

-- CreateIndex
CREATE UNIQUE INDEX "supplies_consumption_record_id_key" ON "supplies"("consumption_record_id");

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_consumption_record_id_fkey" FOREIGN KEY ("consumption_record_id") REFERENCES "consumption_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

