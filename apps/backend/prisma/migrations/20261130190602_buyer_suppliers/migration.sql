-- AlterTable
ALTER TABLE "supplies" ADD COLUMN     "supplier_id" UUID;

-- CreateTable
CREATE TABLE "suppliers" (
    "id" UUID NOT NULL,
    "buyer_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "location" TEXT,
    "products" TEXT,
    "notes" TEXT,
    "seller_id" UUID,
    "invite_token" TEXT,
    "invited_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_invite_token_key" ON "suppliers"("invite_token");

-- CreateIndex
CREATE INDEX "suppliers_buyer_id_idx" ON "suppliers"("buyer_id");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_buyer_id_seller_id_key" ON "suppliers"("buyer_id", "seller_id");

-- CreateIndex
CREATE INDEX "supplies_supplier_id_idx" ON "supplies"("supplier_id");

-- AddForeignKey
ALTER TABLE "supplies" ADD CONSTRAINT "supplies_supplier_id_fkey" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_buyer_id_fkey" FOREIGN KEY ("buyer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suppliers" ADD CONSTRAINT "suppliers_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
