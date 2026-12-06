-- Structured Sri Lankan address parts for saved locations. "address" keeps the formatted address.
-- Nullable so existing rows stay valid; they are completed the next time they are edited.

-- AlterTable
ALTER TABLE "user_locations" ADD COLUMN     "address_line1" TEXT,
ADD COLUMN     "address_line2" TEXT,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'Sri Lanka',
ADD COLUMN     "district" TEXT,
ADD COLUMN     "province" TEXT;
