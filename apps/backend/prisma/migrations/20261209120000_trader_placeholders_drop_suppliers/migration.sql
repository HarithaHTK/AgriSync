-- DropForeignKey
ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_buyer_id_fkey";

-- DropForeignKey
ALTER TABLE "suppliers" DROP CONSTRAINT "suppliers_seller_id_fkey";

-- DropForeignKey
ALTER TABLE "supplies" DROP CONSTRAINT "supplies_supplier_id_fkey";

-- DropIndex
DROP INDEX "supplies_supplier_id_idx";

-- AlterTable
ALTER TABLE "supplies" DROP COLUMN "supplier_id";

-- AlterTable
ALTER TABLE "traders" ADD COLUMN     "placeholder_id" UUID;

-- DropTable
DROP TABLE "suppliers";

-- CreateTable
CREATE TABLE "placeholder_traders" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "location" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "placeholder_traders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "placeholder_traders_email_key" ON "placeholder_traders"("email");

-- CreateIndex
CREATE INDEX "supplies_trader_id_idx" ON "supplies"("trader_id");

-- CreateIndex
CREATE UNIQUE INDEX "traders_owner_id_placeholder_id_key" ON "traders"("owner_id", "placeholder_id");

-- AddForeignKey
ALTER TABLE "traders" ADD CONSTRAINT "traders_placeholder_id_fkey" FOREIGN KEY ("placeholder_id") REFERENCES "placeholder_traders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "placeholder_traders" ADD CONSTRAINT "placeholder_traders_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

