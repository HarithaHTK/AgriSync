-- CreateEnum
CREATE TYPE "AiLanguage" AS ENUM ('EN', 'SI', 'TA');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "ai_language" "AiLanguage" NOT NULL DEFAULT 'EN';
