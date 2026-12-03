-- AlterTable
ALTER TABLE "offer_requests" ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "produce_offers" ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "seller_orders" ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "supply_requests" ADD COLUMN     "imported" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "claimed_at" TIMESTAMPTZ(6),
ADD COLUMN     "created_by_id" UUID,
ADD COLUMN     "phone" TEXT,
ALTER COLUMN "password_hash" DROP NOT NULL,
ALTER COLUMN "role" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data: every saved supplier contact with an email now points at an AgriSync user — the registered user with that
-- email, or a new placeholder (no role, no password) recorded by the contact's owner. Contacts without an email stay
-- unlinked until the owner adds one.
UPDATE "suppliers" SET "email" = lower(trim("email")) WHERE "email" IS NOT NULL;
UPDATE "suppliers" SET "email" = NULL WHERE "email" = '';

INSERT INTO "users" ("id", "email", "first_name", "last_name", "role", "password_hash", "phone", "created_by_id", "created_at", "updated_at")
SELECT DISTINCT ON (s."email")
  gen_random_uuid(),
  s."email",
  split_part(s."name", ' ', 1),
  CASE WHEN position(' ' IN s."name") > 0 THEN substr(s."name", position(' ' IN s."name") + 1) ELSE '' END,
  NULL, NULL, s."phone", s."buyer_id", now(), now()
FROM "suppliers" s
WHERE s."seller_id" IS NULL AND s."email" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "users" u WHERE lower(u."email") = s."email")
ORDER BY s."email", s."created_at";

-- Link, skipping a contact when its owner already has another contact for that user (unique owner+trader).
UPDATE "suppliers" s SET "seller_id" = u."id"
FROM "users" u
WHERE s."seller_id" IS NULL AND s."email" IS NOT NULL AND lower(u."email") = s."email"
  AND u."role" IS DISTINCT FROM 'ADMIN'
  AND NOT EXISTS (SELECT 1 FROM "suppliers" o WHERE o."buyer_id" = s."buyer_id" AND o."seller_id" = u."id")
  AND s."id" = (SELECT min(x."id"::text)::uuid FROM "suppliers" x WHERE x."buyer_id" = s."buyer_id" AND x."email" = s."email" AND x."seller_id" IS NULL);
