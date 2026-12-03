-- Produce is saved to My produce as a draft before the poster adds it to the market.
ALTER TYPE "ProduceOfferStatus" ADD VALUE 'DRAFT' BEFORE 'OPEN';
