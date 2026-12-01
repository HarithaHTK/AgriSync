-- CreateEnum
CREATE TYPE "FeedAudience" AS ENUM ('SELLERS', 'SUPPLIERS', 'ALL');

-- AlterTable
ALTER TABLE "feed_posts" ADD COLUMN     "audience" "FeedAudience" NOT NULL DEFAULT 'SELLERS',
ADD COLUMN     "due_date" DATE,
ADD COLUMN     "order_id" UUID;

-- AlterTable
ALTER TABLE "supply_requests" ADD COLUMN     "piece_id" UUID,
ADD COLUMN     "target_order_id" UUID;

-- AlterTable
ALTER TABLE "order_pieces" ADD COLUMN     "supplier_user_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "feed_posts_order_id_key" ON "feed_posts"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "supply_requests_piece_id_key" ON "supply_requests"("piece_id");

-- CreateIndex
CREATE INDEX "supply_requests_target_order_id_idx" ON "supply_requests"("target_order_id");

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "seller_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_target_order_id_fkey" FOREIGN KEY ("target_order_id") REFERENCES "seller_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "supply_requests" ADD CONSTRAINT "supply_requests_piece_id_fkey" FOREIGN KEY ("piece_id") REFERENCES "order_pieces"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_pieces" ADD CONSTRAINT "order_pieces_supplier_user_id_fkey" FOREIGN KEY ("supplier_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

