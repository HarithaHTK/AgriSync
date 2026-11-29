-- CreateEnum
CREATE TYPE "FeedPostStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "FeedPostEventType" AS ENUM ('PUBLISHED', 'INCREASED', 'REDUCED', 'ARRANGED', 'CLOSED', 'REOPENED', 'WITHDRAWN');

-- CreateTable
CREATE TABLE "feed_posts" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "demand_id" UUID,
    "product" TEXT NOT NULL,
    "category" TEXT,
    "period" "ConsumptionPeriod" NOT NULL,
    "period_start" DATE NOT NULL,
    "unit" TEXT NOT NULL,
    "fulfillment" "DemandFulfillment" NOT NULL,
    "notes" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "supplied" DECIMAL(12,3) NOT NULL,
    "committed" DECIMAL(12,3) NOT NULL,
    "remaining" DECIMAL(12,3) NOT NULL,
    "portions" JSONB NOT NULL DEFAULT '[]',
    "status" "FeedPostStatus" NOT NULL DEFAULT 'OPEN',
    "closed_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "feed_posts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feed_post_events" (
    "id" UUID NOT NULL,
    "post_id" UUID NOT NULL,
    "type" "FeedPostEventType" NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "remaining" DECIMAL(12,3) NOT NULL,
    "previous_quantity" DECIMAL(12,3),
    "previous_remaining" DECIMAL(12,3),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feed_post_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "feed_posts_demand_id_key" ON "feed_posts"("demand_id");

-- CreateIndex
CREATE INDEX "feed_posts_status_updated_at_idx" ON "feed_posts"("status", "updated_at");

-- CreateIndex
CREATE INDEX "feed_posts_user_id_idx" ON "feed_posts"("user_id");

-- CreateIndex
CREATE INDEX "feed_post_events_post_id_created_at_idx" ON "feed_post_events"("post_id", "created_at");

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_posts" ADD CONSTRAINT "feed_posts_demand_id_fkey" FOREIGN KEY ("demand_id") REFERENCES "demands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feed_post_events" ADD CONSTRAINT "feed_post_events_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "feed_posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
