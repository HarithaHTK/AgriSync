-- Roles: USER becomes BUYER (existing regular accounts keep working), add SELLER.
ALTER TYPE "Role" RENAME VALUE 'USER' TO 'BUYER';
ALTER TYPE "Role" ADD VALUE 'SELLER';

-- Role is always set explicitly now (registration picks BUYER/SELLER; the seed creates ADMIN).
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;

-- Split "name" into first_name / last_name, preserving existing data
-- (first word -> first name, the rest -> last name).
ALTER TABLE "users" ADD COLUMN "first_name" TEXT, ADD COLUMN "last_name" TEXT;
UPDATE "users" SET
  "first_name" = split_part(btrim("name"), ' ', 1),
  "last_name"  = CASE WHEN position(' ' IN btrim("name")) > 0
                      THEN btrim(substring(btrim("name") FROM position(' ' IN btrim("name")) + 1))
                      ELSE '' END;
ALTER TABLE "users" ALTER COLUMN "first_name" SET NOT NULL, ALTER COLUMN "last_name" SET NOT NULL;
ALTER TABLE "users" DROP COLUMN "name";
