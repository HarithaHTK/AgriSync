-- Feed posts now count only AGREED and SUPPLIED supplies as taken; PENDING ones stay open to sellers.
ALTER TABLE "feed_posts" RENAME COLUMN "committed" TO "arranged";

-- Recompute existing posts on the new basis (the next demand/supply change records any history).
UPDATE "feed_posts" fp
SET "arranged" = COALESCE((
      SELECT SUM(s."quantity") FROM "supplies" s
      WHERE s."demand_id" = fp."demand_id" AND s."status" IN ('AGREED', 'SUPPLIED')
    ), 0)
WHERE fp."demand_id" IS NOT NULL;

UPDATE "feed_posts" SET "remaining" = GREATEST(0, "quantity" - "arranged") WHERE "demand_id" IS NOT NULL;
