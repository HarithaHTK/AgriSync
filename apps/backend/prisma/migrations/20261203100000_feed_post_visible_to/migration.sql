-- Feed posts: replace the single audience with the set of roles that see the post.
ALTER TABLE "feed_posts" ADD COLUMN "visible_to" "Role"[] NOT NULL DEFAULT ARRAY[]::"Role"[];

-- Keep everyone's current visibility: buyers have always seen other buyers' posts (view only).
UPDATE "feed_posts" SET "visible_to" = CASE "audience"
  WHEN 'SELLERS' THEN ARRAY['BUYER', 'SELLER']::"Role"[]
  WHEN 'ALL' THEN ARRAY['BUYER', 'SELLER', 'SUPPLIER']::"Role"[]
  ELSE ARRAY['SUPPLIER']::"Role"[]
END;

ALTER TABLE "feed_posts" DROP COLUMN "audience";
DROP TYPE "FeedAudience";
