-- Produce offers: the poster chooses who sees each offer on the market.
ALTER TABLE "produce_offers" ADD COLUMN "visible_to" "Role"[] NOT NULL DEFAULT ARRAY[]::"Role"[];

-- Offers already on the market keep today's visibility: every buyer, seller and supplier. Drafts stay empty.
UPDATE "produce_offers" SET "visible_to" = ARRAY['BUYER', 'SELLER', 'SUPPLIER']::"Role"[] WHERE "status" <> 'DRAFT';
